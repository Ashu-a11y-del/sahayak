import { beforeEach, describe, expect, it } from 'vitest';
import { installChromeMock, resetChromeStorage } from './setup/chrome-mock.js';

installChromeMock();

const { useChat } = await import('../src/sidepanel/hooks/useChat.js');
const { STORAGE_KEYS, MAX_CHAT_HISTORY } = await import('../src/shared/constants.js');

beforeEach(() => {
  resetChromeStorage();
});

describe('chat history store', () => {
  it('persists messages to session storage', async () => {
    const store = useChat();
    await store.add({ role: 'user', content: 'hello' });

    const stored = await chrome.storage.session.get([STORAGE_KEYS.CHAT_HISTORY]);
    expect(stored[STORAGE_KEYS.CHAT_HISTORY]).toEqual([{ role: 'user', content: 'hello' }]);
  });

  it('restores a previous conversation', async () => {
    await chrome.storage.session.set({
      [STORAGE_KEYS.CHAT_HISTORY]: [{ role: 'user', content: 'earlier' }]
    });

    const store = useChat();
    const restored = await store.restore();

    expect(restored).toEqual([{ role: 'user', content: 'earlier' }]);
    expect(store.messages).toHaveLength(1);
  });

  it('keeps at most 20 messages', async () => {
    const store = useChat();
    for (let i = 0; i < 25; i++) {
      await store.add({ role: 'user', content: `message ${i}` });
    }

    expect(store.messages).toHaveLength(MAX_CHAT_HISTORY);
    expect(store.messages[0].content).toBe('message 5');
    expect(store.messages[MAX_CHAT_HISTORY - 1].content).toBe('message 24');
  });

  it('returns only the most recent messages for the prompt', async () => {
    const store = useChat();
    for (let i = 0; i < 12; i++) {
      await store.add({ role: 'user', content: `message ${i}` });
    }

    const recent = store.recent(10);
    expect(recent).toHaveLength(10);
    expect(recent[0].content).toBe('message 2');
  });

  it('clears the history', async () => {
    const store = useChat();
    await store.add({ role: 'user', content: 'hello' });
    await store.clear();

    expect(store.messages).toHaveLength(0);
    const stored = await chrome.storage.session.get([STORAGE_KEYS.CHAT_HISTORY]);
    expect(stored[STORAGE_KEYS.CHAT_HISTORY]).toEqual([]);
  });
});
