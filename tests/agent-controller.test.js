import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installChromeMock, resetChromeStorage } from './setup/chrome-mock.js';

installChromeMock();

const { agentController } = await import('../src/background/agent-controller.js');
const { MessageType, AgentState, UserDecision } = await import('../src/shared/types.js');

const actionMap = {
  pageTitle: 'Apply',
  pageUrl: 'https://example.com/apply',
  elements: [
    { id: 1, elementType: 'text-input', tag: 'input', type: 'text', label: 'Full name' },
    { id: 2, elementType: 'button', tag: 'button', type: 'submit', label: 'Submit application' }
  ],
  timestamp: Date.now()
};

function installTabMock({ proposal, executeResult = { success: true } } = {}) {
  const sent = [];

  globalThis.chrome.tabs.sendMessage = vi.fn(async (tabId, message) => {
    sent.push(message);
    if (message.type === MessageType.SCAN_ELEMENTS) return actionMap;
    if (message.type === MessageType.EXECUTE_ACTION) return executeResult;
    return { success: true };
  });

  globalThis.chrome.runtime.sendMessage = vi.fn(async () => undefined);

  return sent;
}

function mockProposal(...proposals) {
  const { apiClient } = globalThis.__apiClient;
  const queue = proposals.length ? proposals : [{ action: 'done', reason: 'finished' }];
  let index = 0;

  vi.spyOn(apiClient, 'generateWithFallback').mockImplementation(async () => {
    const proposal = queue[Math.min(index, queue.length - 1)];
    index++;
    return proposal;
  });

  return apiClient;
}

beforeEach(async () => {
  resetChromeStorage();
  const { apiClient } = await import('../src/background/api-client.js');
  globalThis.__apiClient = { apiClient };
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  agentController.state = agentController.createInitialState();
  agentController.resolveDecision = null;
});

describe('agent controller state machine', () => {
  it('starts idle', () => {
    expect(agentController.getState().status).toBe(AgentState.IDLE);
  });

  it('rejects a second concurrent task', async () => {
    agentController.state.status = AgentState.REASONING;
    await expect(agentController.startTask({ id: '1', instruction: 'x' }, 1)).rejects.toThrow(/already running/i);
  });

  it('awaits approval before executing and then completes on approve', async () => {
    installTabMock();
    mockProposal(
      { action: 'click', targetId: 1, reason: 'focus the field' },
      { action: 'done', reason: 'the form is filled' }
    );

    const task = agentController.startTask({ id: '1', instruction: 'fill the form' }, 7);

    await vi.waitFor(() => expect(agentController.getState().status).toBe(AgentState.AWAITING_APPROVAL));

    const sentBefore = globalThis.chrome.tabs.sendMessage.mock.calls.length;
    expect(sentBefore).toBe(1);

    await agentController.approve();
    await task;

    expect(agentController.getState().status).toBe(AgentState.COMPLETED);
    expect(agentController.getState().stepCount).toBe(1);
  });

  it('skips a step without executing it', async () => {
    installTabMock();
    mockProposal({ action: 'click', targetId: 1, reason: 'focus the field' });

    const task = agentController.startTask({ id: '1', instruction: 'fill the form' }, 7);

    await vi.waitFor(() => expect(agentController.getState().status).toBe(AgentState.AWAITING_APPROVAL));
    await agentController.skip();

    await vi.waitFor(() => expect(agentController.getState().stepCount).toBe(1));

    agentController.stop();
    await task;
  });

  it('stops immediately when the user asks to stop', async () => {
    installTabMock();
    mockProposal({ action: 'click', targetId: 1, reason: 'focus the field' });

    const task = agentController.startTask({ id: '1', instruction: 'fill the form' }, 7);

    await vi.waitFor(() => expect(agentController.getState().status).toBe(AgentState.AWAITING_APPROVAL));
    await agentController.stop();
    await task;

    expect(agentController.getState().status).toBe(AgentState.STOPPED);
  });

  it('fails when the model targets an element that is not on the page', async () => {
    installTabMock();
    mockProposal({ action: 'click', targetId: 999, reason: 'click a missing thing' });

    const task = agentController.startTask({ id: '1', instruction: 'fill the form' }, 7);
    await task;

    expect(agentController.getState().status).toBe(AgentState.FAILED);
  });

  it('fails when the model targets a sensitive field', async () => {
    const mapWithSecret = {
      ...actionMap,
      elements: [...actionMap.elements, { id: 3, tag: 'input', type: 'password', isSensitive: true, label: 'Password' }]
    };
    globalThis.chrome.tabs.sendMessage = vi.fn(async (tabId, message) => {
      if (message.type === MessageType.SCAN_ELEMENTS) return mapWithSecret;
      return { success: true };
    });
    globalThis.chrome.runtime.sendMessage = vi.fn(async () => undefined);

    mockProposal({ action: 'type', targetId: 3, value: 'secret', reason: 'fill password' });

    const task = agentController.startTask({ id: '1', instruction: 'login' }, 7);
    await task;

    expect(agentController.getState().status).toBe(AgentState.FAILED);
  });

  it('finishes when the model returns done', async () => {
    installTabMock();
    mockProposal({ action: 'done', reason: 'the form is already filled' });

    const task = agentController.startTask({ id: '1', instruction: 'fill the form' }, 7);
    await task;

    expect(agentController.getState().status).toBe(AgentState.COMPLETED);
  });

  it('never executes an action without an explicit decision', async () => {
    const sent = installTabMock();
    mockProposal({ action: 'click', targetId: 1, reason: 'focus the field' });

    const task = agentController.startTask({ id: '1', instruction: 'fill the form' }, 7);

    await vi.waitFor(() => expect(agentController.getState().status).toBe(AgentState.AWAITING_APPROVAL));
    expect(sent.filter(m => m.type === MessageType.EXECUTE_ACTION)).toHaveLength(0);

    await agentController.stop();
    await task;
  });

  it('highlights instead of executing in dry run mode', async () => {
    const sent = installTabMock();
    mockProposal(
      { action: 'click', targetId: 1, reason: 'focus the field' },
      { action: 'done', reason: 'the form is filled' }
    );

    await agentController.setDryRun(true);

    const task = agentController.startTask({ id: '1', instruction: 'fill the form' }, 7);
    await vi.waitFor(() => expect(agentController.getState().status).toBe(AgentState.AWAITING_APPROVAL));
    await agentController.approve();
    await task;

    expect(sent.filter(m => m.type === MessageType.EXECUTE_ACTION)).toHaveLength(0);
    expect(sent.filter(m => m.type === MessageType.HIGHLIGHT_ELEMENT)).toHaveLength(1);
  });

  it('ignores approve and skip when no decision is pending', async () => {
    await expect(agentController.approve()).resolves.toBeUndefined();
    await expect(agentController.skip()).resolves.toBeUndefined();
  });

  it('includes the user profile in the agent prompt', async () => {
    installTabMock();
    mockProposal({ action: 'done', reason: 'finished' });

    const { storageManager } = await import('../src/background/storage-manager.js');
    await storageManager.saveProfile({ name: 'Ashu', college: 'MIT', skills: ['JS'] });

    const task = agentController.startTask({ id: '1', instruction: 'fill the form' }, 7);
    await task;

    const prompt = globalThis.__apiClient.apiClient.generateWithFallback.mock.calls[0][0];
    expect(prompt).toContain('Ashu');
    expect(prompt).toContain('MIT');
  });
});
