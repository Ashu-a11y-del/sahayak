import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installChromeMock, resetChromeStorage } from './setup/chrome-mock.js';
import { createPage } from './setup/fake-dom.js';

installChromeMock();

const { AgentController } = await import('../src/background/agent-controller.js');
const { storageManager } = await import('../src/background/storage-manager.js');
const { apiClient } = await import('../src/background/api-client.js');
const { executeActionInPage } = await import('../src/lib/action-executor.js');
const {
  PRACTICE_TASKS,
  buildPracticeTaskInstruction,
  buildPracticeTaskPrompt,
  getPracticeTask,
  listPracticeTasks
} = await import('../src/shared/prompts/practice-tasks.js');
const { MessageType, AgentState, UserDecision } = await import('../src/shared/types.js');

const internshipPage = createPage(
  [
    { selector: '#fullName', tag: 'input', type: 'text', elementType: 'text-input', label: 'Full name' },
    { selector: '#email', tag: 'input', type: 'email', elementType: 'text-input', label: 'Email address' },
    { selector: '#college', tag: 'input', type: 'text', elementType: 'text-input', label: 'College' },
    { selector: '#toStep2', tag: 'button', type: 'button', elementType: 'button', label: 'Next: Role details' },
    {
      selector: '#internshipType',
      tag: 'select',
      elementType: 'select',
      label: 'Internship type',
      selectOptions: [
        { value: 'frontend', text: 'Frontend engineering' },
        { value: 'backend', text: 'Backend engineering' }
      ]
    },
    {
      selector: '#duration',
      tag: 'select',
      elementType: 'select',
      label: 'Duration',
      selectOptions: [
        { value: '3-months', text: '3 months' },
        { value: '6-months', text: '6 months' }
      ]
    },
    {
      selector: '#remoteOk',
      tag: 'select',
      elementType: 'select',
      label: 'Work mode',
      selectOptions: [
        { value: 'remote', text: 'Remote' },
        { value: 'onsite', text: 'On site' }
      ]
    },
    { selector: '#toStep3', tag: 'button', type: 'button', elementType: 'button', label: 'Next: Review' },
    { selector: '#coverNote', tag: 'textarea', elementType: 'textarea', label: 'Cover note' },
    { selector: '#submitApplication', tag: 'button', type: 'submit', elementType: 'button', label: 'Submit application' }
  ],
  { title: 'Internship Application', url: 'https://example.com/internship-form' }
);

const shopPage = createPage(
  [
    {
      selector: '#categoryFilter',
      tag: 'select',
      elementType: 'select',
      label: 'Category',
      selectOptions: [
        { value: 'all', text: 'All categories' },
        { value: 'accessories', text: 'Accessories' }
      ]
    },
    {
      selector: '#priceFilter',
      tag: 'select',
      elementType: 'select',
      label: 'Max price',
      selectOptions: [
        { value: 'all', text: 'Any price' },
        { value: '50', text: 'Under 50' }
      ]
    },
    {
      selector: '#sortOrder',
      tag: 'select',
      elementType: 'select',
      label: 'Sort by',
      selectOptions: [
        { value: 'featured', text: 'Featured' },
        { value: 'price-asc', text: 'Price: low to high' }
      ]
    },
    { selector: '#addKeyboard', tag: 'button', type: 'button', elementType: 'button', label: 'Add to cart' },
    { selector: '#addHub', tag: 'button', type: 'button', elementType: 'button', label: 'Add to cart' },
    { selector: '#checkoutButton', tag: 'button', type: 'button', elementType: 'button', label: 'Checkout' }
  ],
  { title: 'Practice Shop', url: 'https://example.com/shop' }
);

function installPageMock(page) {
  const sent = [];

  globalThis.chrome.tabs.sendMessage = vi.fn(async (tabId, message) => {
    sent.push(message);
    if (message.type === MessageType.SCAN_ELEMENTS) return page.actionMap;
    if (message.type === MessageType.EXECUTE_ACTION) {
      return executeActionInPage({ doc: page.doc, action: message.action, target: message.target });
    }
    return { success: true };
  });

  globalThis.chrome.tabs.get = vi.fn(async () => ({ id: 1, windowId: 1, url: page.actionMap.pageUrl }));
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

async function runWithApproval(controller, expectedSteps) {
  const task = controller.startTask({ id: 'practice', instruction: 'practice task' }, 7);

  for (let step = 0; step < expectedSteps; step++) {
    await vi.waitFor(() => expect(controller.getState().status).toBe(AgentState.AWAITING_APPROVAL));
    await controller.approve();
    await vi.waitFor(() => expect(controller.getState().stepCount).toBe(step + 1));
  }

  await task;
}

beforeEach(async () => {
  resetChromeStorage();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('practice task catalogue', () => {
  it('ships the three practice tasks', () => {
    expect(PRACTICE_TASKS).toHaveLength(3);
    expect(listPracticeTasks().map(task => task.id)).toEqual([
      'internship-form',
      'shop-filters',
      'event-signup'
    ]);
    expect(getPracticeTask('shop-filters').fixture).toBe('tests/fixtures/shop.html');
    expect(getPracticeTask('missing')).toBeNull();
  });

  it('builds a prompt that keeps the agent safe', () => {
    const prompt = buildPracticeTaskPrompt('internship-form');

    expect(prompt).toContain('PRACTICE TASK');
    expect(prompt).toContain('GOAL');
    expect(prompt).toMatch(/never click a submit/i);
    expect(buildPracticeTaskPrompt('missing')).toBeNull();
  });

  it('adds the profile details to the instruction', () => {
    const instruction = buildPracticeTaskInstruction('event-signup', {
      name: 'Ashu',
      college: 'MIT',
      skills: ['JavaScript']
    });

    expect(instruction).toContain('my name is Ashu');
    expect(instruction).toContain('MIT');
    expect(instruction).toContain('JavaScript');
    expect(buildPracticeTaskInstruction('missing')).toBeNull();
  });
});

describe('practice tasks run with approval at every step', () => {
  it('completes the internship form task one approved step at a time', async () => {
    const sent = installPageMock(internshipPage);
    mockProposal(
      { action: 'type', targetId: 1, value: 'Ashu', reason: 'fill the name' },
      { action: 'type', targetId: 2, value: 'ashu@example.com', reason: 'fill the email' },
      { action: 'type', targetId: 3, value: 'MIT', reason: 'fill the college' },
      { action: 'click', targetId: 4, reason: 'go to the role details' },
      { action: 'select', targetId: 5, value: 'frontend', reason: 'pick the internship type' },
      { action: 'select', targetId: 6, value: '6-months', reason: 'pick the duration' },
      { action: 'select', targetId: 7, value: 'remote', reason: 'pick the work mode' },
      { action: 'click', targetId: 8, reason: 'go to the review step' },
      { action: 'type', targetId: 9, value: 'I build web apps.', reason: 'write the cover note' },
      { action: 'done', reason: 'the form is ready for review' }
    );

    const controller = new AgentController();
    await runWithApproval(controller, 9);

    expect(controller.getState().status).toBe(AgentState.COMPLETED);
    expect(controller.getState().stepCount).toBe(9);

    const executions = sent.filter(message => message.type === MessageType.EXECUTE_ACTION);
    expect(executions).toHaveLength(9);
    expect(internshipPage.nodes['#fullName'].value).toBe('Ashu');
    expect(internshipPage.nodes['#internshipType'].value).toBe('frontend');
    expect(internshipPage.nodes['#remoteOk'].value).toBe('remote');
    expect(internshipPage.nodes['#toStep2'].clicked).toBe(true);
    expect(internshipPage.nodes['#submitApplication'].clicked).toBe(false);

    const logs = await storageManager.getActionLogs();
    expect(logs).toHaveLength(10);
    expect(logs.every(entry => entry.decision === UserDecision.APPROVE)).toBe(true);
  });

  it('completes the shop filtering task one approved step at a time', async () => {
    const sent = installPageMock(shopPage);
    mockProposal(
      { action: 'select', targetId: 1, value: 'accessories', reason: 'filter to accessories' },
      { action: 'select', targetId: 2, value: '50', reason: 'filter to cheap items' },
      { action: 'select', targetId: 3, value: 'price-asc', reason: 'sort by price' },
      { action: 'click', targetId: 4, reason: 'add the cheapest accessory' },
      { action: 'done', reason: 'the item is in the cart' }
    );

    const controller = new AgentController();
    await runWithApproval(controller, 4);

    expect(controller.getState().status).toBe(AgentState.COMPLETED);
    expect(controller.getState().stepCount).toBe(4);

    const executions = sent.filter(message => message.type === MessageType.EXECUTE_ACTION);
    expect(executions).toHaveLength(4);
    expect(shopPage.nodes['#categoryFilter'].value).toBe('accessories');
    expect(shopPage.nodes['#priceFilter'].value).toBe('50');
    expect(shopPage.nodes['#sortOrder'].value).toBe('price-asc');
    expect(shopPage.nodes['#addKeyboard'].clicked).toBe(true);
    expect(shopPage.nodes['#checkoutButton'].clicked).toBe(false);

    const logs = await storageManager.getActionLogs();
    expect(logs).toHaveLength(5);
    expect(logs.every(entry => entry.decision === UserDecision.APPROVE)).toBe(true);
  });
});
