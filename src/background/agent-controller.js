import { storageManager } from './storage-manager.js';
import { safetyGuard } from './safety-guard.js';
import { apiClient } from './api-client.js';
import { AgentState, UserDecision, MessageType } from '../shared/types.js';
import { ActionProposalSchema } from '../lib/schema-validator.js';
import { buildAgentPrompt } from '../shared/prompts/agent-loop.js';

class AgentController {
  constructor() {
    this.state = this.createInitialState();
    this.resolveDecision = null;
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
      lastError: null
    };
  }

  async startTask(task, tabId) {
    if (this.state.status !== AgentState.IDLE && this.state.status !== AgentState.COMPLETED && this.state.status !== AgentState.STOPPED && this.state.status !== AgentState.FAILED) {
      throw new Error('Agent already running');
    }

    const prefs = await storageManager.getPreferences();
    const profile = await storageManager.getProfile();

    this.state = {
      ...this.createInitialState(),
      task,
      profile,
      tabId,
      maxSteps: prefs.maxAgentSteps || 20,
      dryRun: this.state.dryRun
    };

    await this.persistState();
    chrome.runtime.sendMessage({ type: MessageType.AGENT_STATUS, status: this.state.status, stepCount: 0 });
    await this.runLoop();
  }

  async stop() {
    this.state.status = AgentState.STOPPED;
    this.state.pendingProposal = null;
    this.releaseDecision(UserDecision.STOP);
    await this.persistState();
    await this.notifyTab({ type: MessageType.ABORT_AGENT });
    chrome.runtime.sendMessage({ type: MessageType.AGENT_STATUS, status: this.state.status, stepCount: this.state.stepCount });
  }

  async skip() {
    if (this.state.status !== AgentState.AWAITING_APPROVAL) return;
    await this.logStep(this.state.pendingProposal, UserDecision.SKIP, null);
    this.releaseDecision(UserDecision.SKIP);
  }

  async approve() {
    if (this.state.status !== AgentState.AWAITING_APPROVAL) return;
    this.releaseDecision(UserDecision.APPROVE);
  }

  async setDryRun(dryRun) {
    this.state.dryRun = Boolean(dryRun);
    await this.persistState();
  }

  releaseDecision(decision) {
    if (!this.resolveDecision) return false;
    const resolve = this.resolveDecision;
    this.resolveDecision = null;
    resolve(decision);
    return true;
  }

  waitForDecision() {
    return new Promise((resolve) => {
      this.resolveDecision = resolve;
    });
  }

  async runLoop() {
    this.state.status = AgentState.SCANNING;
    await this.persistState();

    while (this.state.status !== AgentState.STOPPED) {
      if (this.state.stepCount >= this.state.maxSteps) {
        await this.finish('Maximum step limit reached', AgentState.COMPLETED);
        return;
      }

      try {
        await this.scanAndReason();
        if (this.state.status === AgentState.STOPPED) return;

        if (this.state.pendingProposal?.action === 'done') {
          await this.logStep(this.state.pendingProposal, UserDecision.APPROVE, { success: true });
          await this.finish(this.state.pendingProposal.reason || 'Task complete', AgentState.COMPLETED);
          return;
        }

        const decision = await this.waitForDecision();

        if (decision === UserDecision.STOP) {
          await this.finish('Stopped by user', AgentState.STOPPED);
          return;
        }

        if (decision === UserDecision.SKIP) {
          this.state.stepCount++;
          await this.persistState();
          continue;
        }

        const outcome = await this.executeAction();
        this.state.stepCount++;
        await this.persistState();

        if (!outcome?.success) {
          await this.finish(`Action failed: ${outcome?.error || 'unknown error'}`, AgentState.FAILED);
          return;
        }
      } catch (error) {
        console.error('Agent loop error:', error);
        await this.finish(`Error: ${error.message}`, AgentState.FAILED);
        return;
      }
    }
  }

  async scanAndReason() {
    this.state.status = AgentState.SCANNING;
    await this.persistState();

    const response = await chrome.tabs.sendMessage(this.state.tabId, { type: MessageType.SCAN_ELEMENTS });
    if (!response?.elements) {
      throw new Error('Failed to scan elements');
    }
    this.state.actionMap = response;
    await storageManager.saveCurrentActionMap(this.state.actionMap);

    this.state.status = AgentState.REASONING;
    await this.persistState();

    const proposal = await this.getNextAction();
    const validation = safetyGuard.validateActionProposal(proposal, this.state.actionMap);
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

    this.state.status = AgentState.AWAITING_APPROVAL;
    await storageManager.savePendingProposal(this.state.pendingProposal);
    await this.persistState();

    chrome.runtime.sendMessage({ type: MessageType.ACTION_PROPOSAL, proposal: this.state.pendingProposal });
  }

  async getNextAction() {
    const prompt = this.buildAgentPrompt();
    return apiClient.generateWithFallback(prompt, null, ActionProposalSchema);
  }

  buildAgentPrompt() {
    return buildAgentPrompt({
      task: this.state.task?.instruction || this.state.task,
      actionMap: this.state.actionMap,
      history: this.state.history,
      profile: this.state.profile,
      stepCount: this.state.stepCount,
      maxSteps: this.state.maxSteps
    });
  }

  async executeAction() {
    const { pendingProposal, tabId } = this.state;
    if (!pendingProposal) return { success: false, error: 'No pending action' };

    this.state.status = AgentState.EXECUTING;
    await this.persistState();

    if (this.state.dryRun) {
      await this.notifyTab({ type: MessageType.HIGHLIGHT_ELEMENT, targetId: pendingProposal.targetId });
      await this.logStep(pendingProposal, UserDecision.APPROVE, { success: true, dryRun: true });
      return { success: true, dryRun: true };
    }

    const result = await chrome.tabs.sendMessage(tabId, {
      type: MessageType.EXECUTE_ACTION,
      action: pendingProposal
    });

    await this.logStep(pendingProposal, UserDecision.APPROVE, result);
    return result || { success: false, error: 'No response from page' };
  }

  async logStep(proposal, decision, result) {
    const entry = {
      id: crypto.randomUUID(),
      taskId: this.state.task?.id || 'unknown',
      step: this.state.stepCount + 1,
      timestamp: Date.now(),
      proposal,
      decision,
      result,
      error: result?.error
    };
    this.state.history.push(entry);
    await storageManager.addActionLog(entry);
    chrome.runtime.sendMessage({ type: MessageType.STEP_COMPLETE, logEntry: entry });
  }

  async finish(summary, status = AgentState.COMPLETED) {
    this.state.status = status;
    this.state.pendingProposal = null;
    this.releaseDecision(UserDecision.STOP);
    await this.persistState();

    if (status === AgentState.FAILED) {
      chrome.runtime.sendMessage({ type: MessageType.AGENT_ERROR, error: summary });
    } else {
      chrome.runtime.sendMessage({ type: MessageType.AGENT_COMPLETE, summary });
    }
    chrome.runtime.sendMessage({ type: MessageType.AGENT_STATUS, status: this.state.status, stepCount: this.state.stepCount });
  }

  async notifyTab(message) {
    try {
      return await chrome.tabs.sendMessage(this.state.tabId, message);
    } catch {
      return null;
    }
  }

  async persistState() {
    await storageManager.saveAgentState(this.state);
  }

  getState() {
    return { ...this.state };
  }
}

export const agentController = new AgentController();
