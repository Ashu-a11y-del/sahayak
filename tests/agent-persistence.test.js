import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installChromeMock, resetChromeStorage } from './setup/chrome-mock.js';

installChromeMock();

const { AgentController } = await import('../src/background/agent-controller.js');
const { storageManager } = await import('../src/background/storage-manager.js');
const { apiClient } = await import('../src/background/api-client.js');
const { MessageType, AgentState, UserDecision } = await import('../src/shared/types.js');

const actionMap = {
  pageTitle: 'Internship Application',
  pageUrl: 'https://example.com/apply',
  elements: [
    { id: 1, elementType: 'text-input', tag: 'input', type: 'text', label: 'Full name', selector: '#fullName' },
    { id: 2, elementType: 'button', tag: 'button', type: 'button', label: 'Next step', selector: '#next' },
    {
      id: 3,
      elementType: 'text-input',
      tag: 'input',
      type: 'password',
      label: 'Account password',
      selector: '#password',
      isSensitive: true,
      sensitiveReason: 'password field'
    }
  ],
  timestamp: Date.now()
};

function installTabMock({ executeResult = { success: true, pageState: { title: 'Step 2', interactiveCount: 4 } } } = {}) {
  const sent = [];

  globalThis.chrome.tabs.sendMessage = vi.fn(async (tabId, message) => {
    sent.push(message);
    if (message.type === MessageType.SCAN_ELEMENTS) return actionMap;
    if (message.type === MessageType.EXECUTE_ACTION) return executeResult;
    return { success: true };
  });

  globalThis.chrome.tabs.get = vi.fn(async () => ({ id: 1, windowId: 1, url: 'https://example.com/apply' }));
  globalThis.chrome.runtime.sendMessage = vi.fn(async () => undefined);

  return sent;
}

function mockProposal(...proposals) {
  const queue = proposals.length ? proposals : [{ action: 'done', reason: 'finished' }];
  let index = 0;

  vi.spyOn(apiClient, 'generateWithFallback').mockImplementation(async () => {
    const proposal = queue[Math.min(index, queue.length - 1)];
    index++;
    return proposal;
  });
}

beforeEach(async () => {
  resetChromeStorage();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('agent progress persistence', () => {
  it('saves the state and the history after every step', async () => {
    installTabMock();
    mockProposal(
      { action: 'type', targetId: 1, value: 'Ashu', reason: 'fill the name' },
      { action: 'done', reason: 'the form is filled' }
    );

    const controller = new AgentController();
    const task = controller.startTask({ id: 'task-1', instruction: 'fill the form' }, 7);

    await vi.waitFor(() => expect(controller.getState().status).toBe(AgentState.AWAITING_APPROVAL));
    await controller.approve();
    await task;

    const saved = await storageManager.getAgentState();
    expect(saved.status).toBe(AgentState.COMPLETED);
    expect(saved.stepCount).toBe(1);
    expect(saved.history).toHaveLength(2);
    expect(saved.history[0].proposal.action).toBe('type');
    expect(saved.history[0].decision).toBe(UserDecision.APPROVE);
    expect(saved.history[1].proposal.action).toBe('done');

    const logs = await storageManager.getActionLogs();
    expect(logs).toHaveLength(2);
    expect(logs[0].result.pageState.title).toBe('Step 2');
  });

  it('takes the step limit from the saved preferences', async () => {
    installTabMock();
    mockProposal({ action: 'done', reason: 'finished' });
    await storageManager.savePreferences({ maxAgentSteps: 5 });

    const controller = new AgentController();
    await controller.startTask({ id: 'task-2', instruction: 'do it' }, 7);

    expect(controller.getState().maxSteps).toBe(5);
    await controller.stop();
  });

  it('stops at the step limit instead of looping forever', async () => {
    const sent = installTabMock();
    mockProposal({ action: 'click', targetId: 2, reason: 'keep going' });

    const controller = new AgentController();
    const task = controller.startTask({ id: 'task-3', instruction: 'keep clicking' }, 7);

    for (let step = 0; step < 20; step++) {
      await vi.waitFor(() => expect(controller.getState().status).toBe(AgentState.AWAITING_APPROVAL));
      const before = controller.getState().stepCount;
      await controller.approve();
      await vi.waitFor(() => expect(controller.getState().stepCount).toBe(before + 1));
    }

    await task;

    expect(controller.getState().status).toBe(AgentState.COMPLETED);
    expect(controller.getState().stepCount).toBe(20);
    expect(sent.filter(message => message.type === MessageType.EXECUTE_ACTION)).toHaveLength(20);
  });

  it('restores a pending proposal after the background worker was suspended', async () => {
    const sent = installTabMock();
    mockProposal(
      { action: 'click', targetId: 2, reason: 'go to the next step' },
      { action: 'done', reason: 'finished' }
    );

    const first = new AgentController();
    const task = first.startTask({ id: 'task-4', instruction: 'move to step 2' }, 7);
    await vi.waitFor(() => expect(first.getState().status).toBe(AgentState.AWAITING_APPROVAL));

    const saved = await storageManager.getAgentState();
    expect(saved.status).toBe(AgentState.AWAITING_APPROVAL);
    expect(saved.pendingProposal.targetId).toBe(2);

    const revived = new AgentController();
    const restored = await revived.restore();

    expect(restored.status).toBe(AgentState.AWAITING_APPROVAL);
    expect(restored.pendingProposal.targetId).toBe(2);
    expect(restored.stepCount).toBe(0);

    await revived.approve();
    await revived.loopPromise;

    expect(sent.filter(message => message.type === MessageType.EXECUTE_ACTION)).toHaveLength(1);

    first.releaseDecision(UserDecision.STOP);
    await task;
  });

  it('marks an interrupted run as stopped when no proposal was pending', async () => {
    await storageManager.saveAgentState({
      status: AgentState.EXECUTING,
      task: { id: 'task-5', instruction: 'do it' },
      tabId: 7,
      stepCount: 3,
      maxSteps: 20,
      pendingProposal: null,
      history: []
    });

    const revived = new AgentController();
    const restored = await revived.restore();

    expect(restored.status).toBe(AgentState.STOPPED);
    expect(restored.lastError).toMatch(/interrupted/i);
    expect(restored.stepCount).toBe(3);
  });

  it('records skipped steps without running them', async () => {
    const sent = installTabMock();
    mockProposal({ action: 'click', targetId: 2, reason: 'not needed' });

    const controller = new AgentController();
    const task = controller.startTask({ id: 'task-6', instruction: 'skip it' }, 7);

    await vi.waitFor(() => expect(controller.getState().status).toBe(AgentState.AWAITING_APPROVAL));
    await controller.skip();

    await vi.waitFor(() => expect(controller.getState().stepCount).toBe(1));
    expect(sent.filter(message => message.type === MessageType.EXECUTE_ACTION)).toHaveLength(0);

    const logs = await storageManager.getActionLogs();
    expect(logs[0].decision).toBe(UserDecision.SKIP);

    await controller.stop();
    await task;
  });
});

describe('agent safety integration', () => {
  it('refuses to start on a blocked page', async () => {
    installTabMock();
    globalThis.chrome.tabs.get = vi.fn(async () => ({ id: 1, windowId: 1, url: 'https://mybank.example.com/login' }));

    const controller = new AgentController();

    await expect(controller.startTask({ id: 'task-7', instruction: 'log in' }, 7)).rejects.toThrow(/cannot run/i);
    expect(controller.getState().status).toBe(AgentState.IDLE);
  });

  it('hides sensitive fields from the model prompt', async () => {
    installTabMock();
    mockProposal({ action: 'done', reason: 'finished' });

    const controller = new AgentController();
    await controller.startTask({ id: 'task-8', instruction: 'fill the form' }, 7);

    const prompt = apiClient.generateWithFallback.mock.calls[0][0];
    expect(prompt).toContain('id=1');
    expect(prompt).not.toContain('id=3');
    expect(prompt).not.toContain('Account password');
  });

  it('blocks a proposal that targets a sensitive field', async () => {
    installTabMock();
    mockProposal({ action: 'type', targetId: 3, value: 'secret', reason: 'fill the password' });

    const controller = new AgentController();
    await controller.startTask({ id: 'task-9', instruction: 'log in' }, 7);

    expect(controller.getState().status).toBe(AgentState.FAILED);
    expect(controller.getState().lastError).toMatch(/safety check failed/i);
  });
});
