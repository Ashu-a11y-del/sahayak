import { storageManager } from './storage-manager.js';
import { safetyGuard } from './safety-guard.js';
import { apiClient } from './api-client.js';
import { AgentState, UserDecision, MessageType, ActionType } from '../shared/types.js';
import { ActionProposalSchema } from '../lib/schema-validator.js';
import { buildAgentPrompt } from '../shared/prompts/agent-loop.js';
import { MAX_AGENT_HISTORY } from '../shared/constants.js';
import { sendToTab } from './tab-bridge.js';

const TERMINAL_STATES = [AgentState.COMPLETED, AgentState.STOPPED, AgentState.FAILED];
const INTERRUPTED_STATES = [AgentState.SCANNING, AgentState.REASONING, AgentState.EXECUTING];

export class AgentController {
  constructor() {
    this.state = this.createInitialState();
    this.resolveDecision = null;
    this.pendingDecision = null;
    this.loopPromise = null;
    this.restored = false;
  }

  createInitialState() {
    return {
      status: AgentState.IDLE,
      task: null,
      actionMap: null,
      stepCount: 0,
      maxSteps: 20,
      pendingProposal: null,
      history: [],
      tabId: null,
      dryRun: false,
      privatePage: false,
      lastError: null,
      startedAt: null,
      updatedAt: Date.now()
    };
  }

  async startTask(task, tabId) {
    if (this.state.status !== AgentState.IDLE && !TERMINAL_STATES.includes(this.state.status)) {
      throw new Error('Agent already running');
    }

    const pageCheck = await this.checkPageAllowed(tabId);
    if (!pageCheck.allowed) {
      throw new Error(`Agent cannot run on this page: ${pageCheck.reason}`);
    }

    const prefs = await storageManager.getPreferences();
    const profile = await storageManager.getProfile();

    this.state = {
      ...this.createInitialState(),
      task,
      profile,
      tabId,
      maxSteps: Number(prefs.maxAgentSteps) || 20,
      dryRun: this.state.dryRun,
      startedAt: Date.now()
    };
    this.pendingDecision = null;

    await this.persistState();
    this.notifyStatus();
    await this.ensureLoopRunning();
  }

  async stop() {
    this.state.status = AgentState.STOPPED;
    this.state.pendingProposal = null;
    this.pendingDecision = null;
    this.releaseDecision(UserDecision.STOP);

    apiClient.abort('agent');

    await this.persistState();
    await this.notifyTab({ type: MessageType.ABORT_AGENT });
    this.notifyStatus();
  }

  async skip() {
    if (this.state.status !== AgentState.AWAITING_APPROVAL) return;
    this.releaseDecision(UserDecision.SKIP);
    this.ensureLoopRunning().catch(() => {});
  }

  async approve() {
    if (this.state.status !== AgentState.AWAITING_APPROVAL) return;
    this.releaseDecision(UserDecision.APPROVE);
    this.ensureLoopRunning().catch(() => {});
  }

  async setDryRun(dryRun) {
    this.state.dryRun = Boolean(dryRun);
    await this.persistState();
  }

  async setMaxSteps(maxSteps) {
    const value = Number(maxSteps);
    if (!Number.isFinite(value) || value < 1) return;
    this.state.maxSteps = Math.min(Math.floor(value), 100);
    await this.persistState();
  }

  releaseDecision(decision) {
    if (this.resolveDecision) {
      const resolve = this.resolveDecision;
      this.resolveDecision = null;
      resolve(decision);
      return true;
    }
    this.pendingDecision = { decision, step: this.state.stepCount + 1 };
    return false;
  }

  waitForDecision() {
    return new Promise((resolve) => {
      this.resolveDecision = resolve;
    });
  }

  async acquireDecision() {
    if (this.pendingDecision) {
      const pending = this.pendingDecision;
      this.pendingDecision = null;
      if (pending.step === this.state.stepCount + 1) {
        return pending.decision;
      }
    }
    return this.waitForDecision();
  }

  ensureLoopRunning() {
    if (this.loopPromise) return this.loopPromise;

    this.loopPromise = this.runLoop().finally(() => {
      this.loopPromise = null;
    });

    return this.loopPromise;
  }

  async runLoop() {
    if (!this.state.pendingProposal) {
      this.state.status = AgentState.SCANNING;
      await this.persistState();
    }

    while (this.state.status !== AgentState.STOPPED) {
      if (this.state.stepCount >= this.state.maxSteps) {
        await this.finish('Maximum step limit reached', AgentState.COMPLETED);
        return;
      }

      try {
        if (!this.state.pendingProposal) {
          await this.scanAndReason();
          if (this.state.status === AgentState.STOPPED) return;
        }

        const proposal = this.state.pendingProposal;
        if (!proposal) {
          throw new Error('The agent did not produce a proposal');
        }

        if (proposal.action === ActionType.DONE) {
          await this.logStep(proposal, UserDecision.APPROVE, { success: true, detail: 'done' });
          await this.finish(proposal.reason || 'Task complete', AgentState.COMPLETED);
          return;
        }

        const decision = await this.acquireDecision();

        if (decision === UserDecision.STOP) {
          await this.finish('Stopped by user', AgentState.STOPPED);
          return;
        }

        if (decision === UserDecision.SKIP) {
          await this.logStep(proposal, UserDecision.SKIP, { success: true, skipped: true });
          this.state.pendingProposal = null;
          this.state.stepCount++;
          await this.persistState();
          continue;
        }

        const outcome = await this.executeAction(proposal);
        this.state.pendingProposal = null;
        this.state.stepCount++;
        await this.persistState();

        if (this.state.status === AgentState.STOPPED) return;

        if (!outcome?.success) {
          await this.finish(`Action failed: ${outcome?.error || 'unknown error'}`, AgentState.FAILED);
          return;
        }
      } catch (error) {
        if (this.state.status === AgentState.STOPPED) return;
        console.error('Agent loop error:', error);
        await this.finish(`Error: ${error.message}`, AgentState.FAILED);
        return;
      }
    }
  }

  async scanAndReason() {
    this.state.status = AgentState.SCANNING;
    await this.persistState();

    const response = await sendToTab(this.state.tabId, { type: MessageType.SCAN_ELEMENTS }, { inject: 'scanner' });
    if (!response?.elements) {
      throw new Error('Failed to scan elements');
    }
    this.state.actionMap = response;
    await storageManager.saveCurrentActionMap(response);

    const hasPasswordField = response.elements.some(
      element => element.isSensitive && /password/i.test(String(element.sensitiveReason || ''))
    );
    this.state.privatePage = hasPasswordField;

    this.state.status = AgentState.REASONING;
    await this.persistState();

    const safeActionMap = safetyGuard.createSafeActionMap(response);
    const proposal = await this.getNextAction(safeActionMap);
    const validation = safetyGuard.validateActionProposal(proposal, response);
    if (!validation.valid) {
      throw new Error(`Safety check failed: ${validation.reason}`);
    }

    this.state.pendingProposal = {
      ...proposal,
      requiresExtraConfirm: Boolean(validation.requiresExtraConfirm),
      target: validation.element
        ? {
            id: validation.element.id,
            elementType: validation.element.elementType,
            label: validation.element.label || validation.element.text || validation.element.placeholder || ''
          }
        : null
    };
    this.pendingDecision = null;

    this.state.status = AgentState.AWAITING_APPROVAL;
    await storageManager.savePendingProposal(this.state.pendingProposal);
    await this.persistState();

    this.sendToPanel({
      type: MessageType.ACTION_PROPOSAL,
      proposal: { ...this.state.pendingProposal, step: this.state.stepCount + 1 }
    });
    this.notifyStatus();
  }

  async getNextAction(actionMap = this.state.actionMap) {
    const prompt = this.buildAgentPrompt(actionMap);
    return apiClient.generateWithFallback(prompt, null, ActionProposalSchema, false, { abortTag: 'agent' });
  }

  buildAgentPrompt(actionMap = this.state.actionMap) {
    return buildAgentPrompt({
      task: this.state.task?.instruction || this.state.task,
      actionMap,
      history: this.state.history,
      profile: this.state.profile,
      stepCount: this.state.stepCount,
      maxSteps: this.state.maxSteps
    });
  }

  resolveTarget(targetId) {
    const element = this.state.actionMap?.elements?.find(e => e.id === targetId);
    if (!element) return null;

    return {
      id: element.id,
      selector: element.selector,
      tag: element.tag,
      type: element.type,
      elementType: element.elementType,
      label: element.label || element.text || element.placeholder || '',
      isSensitive: Boolean(element.isSensitive)
    };
  }

  async executeAction(proposal) {
    const { tabId, dryRun } = this.state;
    if (!proposal) return { success: false, error: 'No pending action' };

    this.state.status = AgentState.EXECUTING;
    await this.persistState();

    if (dryRun) {
      await this.notifyTab({ type: MessageType.HIGHLIGHT_ELEMENT, targetId: proposal.targetId });
      await this.logStep(proposal, UserDecision.APPROVE, { success: true, dryRun: true });
      return { success: true, dryRun: true };
    }

    const pageCheck = await this.checkPageAllowed(tabId);
    if (!pageCheck.allowed) {
      const blocked = { success: false, error: `Blocked page: ${pageCheck.reason}` };
      await this.logStep(proposal, UserDecision.APPROVE, blocked);
      return blocked;
    }

    const target = this.resolveTarget(proposal.targetId);
    if (!target) {
      const missing = { success: false, error: `Element ${proposal.targetId} is no longer available` };
      await this.logStep(proposal, UserDecision.APPROVE, missing);
      return missing;
    }

    let result = null;
    try {
      result = await sendToTab(tabId, {
        type: MessageType.EXECUTE_ACTION,
        action: proposal,
        target
      }, { inject: 'executor' });
    } catch (error) {
      result = { success: false, error: error?.message || 'The page did not respond' };
    }

    const outcome = result || { success: false, error: 'No response from page' };
    const safeOutcome = this.redactPrivatePageState(outcome);
    await this.logStep(proposal, UserDecision.APPROVE, safeOutcome);
    return safeOutcome;
  }

  redactPrivatePageState(outcome) {
    if (!this.state.privatePage || !outcome?.pageState?.textSample) {
      return outcome;
    }
    return {
      ...outcome,
      pageState: { ...outcome.pageState, textSample: '' }
    };
  }

  async logStep(proposal, decision, result) {
    const entry = {
      id: crypto.randomUUID(),
      taskId: this.state.task?.id || 'unknown',
      step: this.state.stepCount + 1,
      timestamp: Date.now(),
      proposal: {
        action: proposal?.action,
        targetId: proposal?.targetId ?? null,
        value: proposal?.value,
        reason: proposal?.reason,
        target: proposal?.target || null
      },
      decision,
      result: result?.dryRun ? { ...result, dryRun: true } : result || null,
      error: result?.error || null
    };

    this.state.history.push(entry);
    if (this.state.history.length > MAX_AGENT_HISTORY) {
      this.state.history = this.state.history.slice(-MAX_AGENT_HISTORY);
    }

    await storageManager.addActionLog(entry);
    this.sendToPanel({ type: MessageType.STEP_COMPLETE, logEntry: entry });
  }

  async finish(summary, status = AgentState.COMPLETED) {
    const finalStatus = this.state.status === AgentState.STOPPED ? AgentState.STOPPED : status;
    const finalSummary = finalStatus === AgentState.STOPPED ? 'Stopped by user' : summary;

    this.state.status = finalStatus;
    this.state.pendingProposal = null;
    this.state.lastError = finalStatus === AgentState.FAILED ? summary : this.state.lastError;
    this.pendingDecision = null;

    if (this.resolveDecision) {
      const resolve = this.resolveDecision;
      this.resolveDecision = null;
      resolve(UserDecision.STOP);
    }

    await this.persistState();

    if (finalStatus === AgentState.FAILED) {
      this.sendToPanel({ type: MessageType.AGENT_ERROR, error: finalSummary });
    } else {
      this.sendToPanel({ type: MessageType.AGENT_COMPLETE, summary: finalSummary });
    }
    this.notifyStatus();
  }

  async checkPageAllowed(tabId) {
    if (!tabId) return { allowed: true };

    try {
      const tab = await chrome.tabs.get(tabId);
      const url = tab?.url;
      if (!url) return { allowed: true };

      const blockedSites = await storageManager.getBlockedSites();
      const check = safetyGuard.isPageBlocked(url, blockedSites);
      if (check.blocked) return { allowed: false, reason: check.reason };

      const privateCheck = safetyGuard.isPrivatePage(url, tab?.title || '');
      if (privateCheck.private) {
        return { allowed: false, reason: `Private page detected (${privateCheck.reason})` };
      }

      return { allowed: true };
    } catch {
      return { allowed: true };
    }
  }

  async notifyTab(message) {
    try {
      return await chrome.tabs.sendMessage(this.state.tabId, message);
    } catch {
      return null;
    }
  }

  sendToPanel(payload) {
    try {
      const result = chrome.runtime.sendMessage(payload);
      if (result && typeof result.catch === 'function') {
        result.catch(() => {});
      }
    } catch {
      // no side panel is listening
    }
  }

  notifyStatus() {
    this.sendToPanel({
      type: MessageType.AGENT_STATUS,
      status: this.state.status,
      stepCount: this.state.stepCount,
      maxSteps: this.state.maxSteps
    });
  }

  async persistState() {
    this.state.updatedAt = Date.now();
    await storageManager.saveAgentState(this.state);
  }

  async ensureRestored() {
    if (this.restored) return this.getState();
    this.restored = true;
    await this.restore();
    return this.getState();
  }

  async restore() {
    const saved = await storageManager.getAgentState();
    if (!saved || !saved.status) return null;
    if (saved.status === AgentState.IDLE) return null;

    this.state = { ...this.createInitialState(), ...saved };

    if (INTERRUPTED_STATES.includes(this.state.status)) {
      if (this.state.pendingProposal) {
        this.state.status = AgentState.AWAITING_APPROVAL;
      } else {
        this.state.status = AgentState.STOPPED;
        this.state.lastError = 'The agent was interrupted when the browser suspended the background worker';
      }
    }

    await this.persistState();
    return this.getState();
  }

  getState() {
    return { ...this.state };
  }

  reset() {
    this.state = this.createInitialState();
    this.pendingDecision = null;
    this.resolveDecision = null;
    this.loopPromise = null;
  }
}

export const agentController = new AgentController();
