import { storageManager } from './storage-manager.js';
import { safetyGuard } from './safety-guard.js';
import { apiClient } from './api-client.js';
import { STORAGE_KEYS, MAX_ACTION_LOGS } from '../shared/constants.js';
import { AgentState, UserDecision, ActionType, MessageType } from '../shared/types.js';
import { ActionProposalSchema } from '../lib/schema-validator.js';
import { validate } from '../lib/schema-validator.js';

class AgentController {
  constructor() {
    this.state = {
      status: AgentState.IDLE,
      task: null,
      actionMap: null,
      stepCount: 0,
      maxSteps: 20,
      pendingProposal: null,
      history: [],
      tabId: null
    };
    this.resolveDecision = null;
    this.decisionPromise = null;
  }

  async startTask(task, tabId) {
    if (this.state.status !== AgentState.IDLE) {
      throw new Error('Agent already running');
    }
    this.state = {
      status: AgentState.IDLE,
      task,
      actionMap: null,
      stepCount: 0,
      maxSteps: (await storageManager.getPreferences()).maxAgentSteps || 20,
      pendingProposal: null,
      history: [],
      tabId
    };
    await this.persistState();
    await this.runLoop();
  }

  async stop() {
    this.state.status = AgentState.STOPPED;
    this.state.pendingProposal = null;
    if (this.resolveDecision) {
      this.resolveDecision(UserDecision.STOP);
      this.resolveDecision = null;
    }
    await this.persistState();
    chrome.tabs.sendMessage(this.state.tabId, { type: MessageType.ABORT_AGENT });
  }

  async skip() {
    if (this.state.status === AgentState.AWAITING_APPROVAL) {
      await this.logStep(this.state.pendingProposal, UserDecision.SKIP, null);
      this.resolveDecision(UserDecision.SKIP);
    }
  }

  async approve() {
    if (this.state.status === AgentState.AWAITING_APPROVAL) {
      this.resolveDecision(UserDecision.APPROVE);
    }
  }

  async setDryRun(dryRun) {
    this.state.dryRun = dryRun;
    await this.persistState();
  }

  async runLoop() {
    this.state.status = AgentState.SCANNING;
    await this.persistState();

    while (this.state.status !== AgentState.STOPPED && this.state.status !== AgentState.IDLE) {
      if (this.state.stepCount >= this.state.maxSteps) {
        await this.finish('Max steps reached');
        break;
      }

      try {
        await this.scanAndReason();
        if (this.state.status === AgentState.STOPPED) break;

        const decision = await this.waitForDecision();
        if (decision === UserDecision.STOP) {
          await this.finish('Stopped by user');
          break;
        }
        if (decision === UserDecision.SKIP) {
          this.state.stepCount++;
          await this.persistState();
          continue;
        }

        await this.executeAction();
        this.state.stepCount++;
        await this.persistState();
      } catch (error) {
        console.error('Agent loop error:', error);
        await this.finish(`Error: ${error.message}`);
        break;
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

    this.state.pendingProposal = { ...proposal, requiresExtraConfirm: validation.requiresExtraConfirm };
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
    const { task, actionMap, history, stepCount } = this.state;
    const elements = actionMap.elements.map(el => ({
      id: el.id,
      tag: el.tag,
      type: el.type,
      text: el.text?.slice(0, 100),
      placeholder: el.placeholder,
      isSensitive: el.isSensitive
    })).slice(0, 50);

    return `You are a browser automation agent. Complete the task step by step.

Task: ${task}
Step: ${stepCount + 1} of ${this.state.maxSteps}
Page: ${actionMap.pageTitle} (${actionMap.pageUrl})

Available elements (id, tag, type, text, placeholder, sensitive):
${JSON.stringify(elements, null, 2)}

Previous actions:
${history.map((h, i) => `${i + 1}. ${h.proposal.action} #${h.proposal.targetId} - ${h.proposal.reason} -> ${h.decision}`).join('\n') || 'None'}

Return ONLY a JSON object with:
- action: "click" | "type" | "select" | "scroll" | "done"
- targetId: number (required for click/type/select/scroll)
- value: string (required for type/select)
- reason: string (one line explaining why)

Rules:
- Only use elements from the list above
- Never target sensitive fields (password, OTP, card)
- If task is complete, return action: "done"
- Be concise`;
  }

  waitForDecision() {
    return new Promise((resolve) => {
      this.resolveDecision = resolve;
      this.decisionPromise = new Promise(r => r);
    });
  }

  async executeAction() {
    const { pendingProposal, actionMap, tabId } = this.state;
    if (!pendingProposal) return;

    this.state.status = AgentState.EXECUTING;
    await this.persistState();

    if (this.state.dryRun) {
      await chrome.tabs.sendMessage(tabId, { type: MessageType.HIGHLIGHT_ELEMENT, targetId: pendingProposal.targetId });
      await this.logStep(pendingProposal, UserDecision.APPROVE, { dryRun: true });
      return;
    }

    const result = await chrome.tabs.sendMessage(tabId, { 
      type: MessageType.EXECUTE_ACTION, 
      action: pendingProposal 
    });

    await this.logStep(pendingProposal, UserDecision.APPROVE, result);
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

  async finish(summary) {
    this.state.status = AgentState.IDLE;
    await this.persistState();
    chrome.runtime.sendMessage({ type: MessageType.AGENT_COMPLETE, summary });
  }

  async persistState() {
    await storageManager.saveAgentState(this.state);
  }

  getState() {
    return { ...this.state };
  }
}

export const agentController = new AgentController();