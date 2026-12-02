import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installChromeMock, resetChromeStorage } from './setup/chrome-mock.js';

installChromeMock();

const { apiClient } = await import('../src/background/api-client.js');
const { MessageType } = await import('../src/shared/types.js');
const { handleFindElement, handleScanPage } = await import('../src/background/service-worker.js');

const actionMap = {
  pageTitle: 'Apply',
  pageUrl: 'https://example.com/apply',
  elements: [
    { id: 1, elementType: 'text-input', tag: 'input', type: 'text', label: 'Full name' },
    { id: 2, elementType: 'button', tag: 'button', type: 'submit', label: 'Submit application' },
    { id: 3, elementType: 'text-input', tag: 'input', type: 'password', label: 'Password', isSensitive: true }
  ],
  timestamp: Date.now()
};

let broadcasts = [];
let tabMessages = [];

function installMocks({ selection } = {}) {
  broadcasts = [];
  tabMessages = [];

  globalThis.chrome.tabs.sendMessage = vi.fn(async (tabId, message) => {
    tabMessages.push(message);
    if (message.type === MessageType.SCAN_ELEMENTS) return actionMap;
    return { success: true };
  });

  globalThis.chrome.runtime.sendMessage = vi.fn(async (message) => {
    broadcasts.push(message);
  });

  if (selection) {
    vi.spyOn(apiClient, 'generateWithFallback').mockResolvedValue(selection);
  }
}

function broadcastOfType(type) {
  return broadcasts.find(message => message.type === type);
}

beforeEach(() => {
  resetChromeStorage();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('find element flow', () => {
  it('highlights the matched element and reports it to the panel', async () => {
    installMocks({ selection: { targetId: 2, reason: 'the submit button' } });

    await handleFindElement(7, 'the submit button');

    const highlight = tabMessages.find(message => message.type === MessageType.HIGHLIGHT_ELEMENT);
    expect(highlight).toBeTruthy();
    expect(highlight.targetId).toBe(2);

    const found = broadcastOfType(MessageType.ELEMENT_FOUND);
    expect(found).toBeTruthy();
    expect(found.targetId).toBe(2);
    expect(found.element.elementType).toBe('button');
  });

  it('rejects a target id that is not on the page', async () => {
    installMocks({ selection: { targetId: 99, reason: 'made up' } });

    await handleFindElement(7, 'something else');

    expect(broadcastOfType(MessageType.ELEMENT_NOT_FOUND)).toBeTruthy();
    expect(broadcastOfType(MessageType.ELEMENT_FOUND)).toBeUndefined();
    expect(tabMessages.find(m => m.type === MessageType.HIGHLIGHT_ELEMENT)).toBeUndefined();
  });

  it('refuses to highlight a sensitive field', async () => {
    installMocks({ selection: { targetId: 3, reason: 'the password box' } });

    await handleFindElement(7, 'the password box');

    const notFound = broadcastOfType(MessageType.ELEMENT_NOT_FOUND);
    expect(notFound).toBeTruthy();
    expect(notFound.error).toMatch(/restricted/i);
  });

  it('rejects an empty query', async () => {
    installMocks();

    await handleFindElement(7, '   ');

    expect(broadcastOfType(MessageType.ELEMENT_NOT_FOUND)).toBeTruthy();
    expect(globalThis.chrome.tabs.sendMessage).not.toHaveBeenCalled();
  });

  it('reports an error when the page has no elements', async () => {
    broadcasts = [];
    globalThis.chrome.tabs.sendMessage = vi.fn(async () => ({ elements: [] }));
    globalThis.chrome.runtime.sendMessage = vi.fn(async (message) => broadcasts.push(message));

    await handleFindElement(7, 'anything');

    expect(broadcastOfType(MessageType.ELEMENT_NOT_FOUND)).toBeTruthy();
  });
});

describe('scan page flow', () => {
  it('stores the action map and tells the panel how many elements were found', async () => {
    installMocks();

    await handleScanPage(7);

    const ready = broadcastOfType(MessageType.ACTION_MAP_READY);
    expect(ready).toBeTruthy();
    expect(ready.count).toBe(3);

    const { storageManager } = await import('../src/background/storage-manager.js');
    const stored = await storageManager.getCurrentActionMap();
    expect(stored.elements).toHaveLength(3);
  });
});

describe('message type contract for the agent', () => {
  it('defines the find and scan message types', () => {
    for (const type of [
      'FIND_ELEMENT',
      'SCAN_PAGE',
      'ELEMENT_FOUND',
      'ELEMENT_NOT_FOUND',
      'ACTION_MAP_READY',
      'AGENT_STATUS'
    ]) {
      expect(MessageType[type], `missing ${type}`).toBeTruthy();
    }
  });
});
