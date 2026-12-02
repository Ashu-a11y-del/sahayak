import { STORAGE_KEYS, MAX_CHAT_HISTORY } from '../../shared/constants.js';

function getSessionStorage() {
  try {
    return globalThis.chrome?.storage?.session ?? null;
  } catch {
    return null;
  }
}

/**
 * Conversation history backed by chrome.storage.session so it survives a
 * service worker restart and a side panel reload (20 message limit).
 */
export function useChat({ storageKey = STORAGE_KEYS.CHAT_HISTORY, maxMessages = MAX_CHAT_HISTORY } = {}) {
  let messages = [];

  async function persist(list) {
    const session = getSessionStorage();
    if (!session) return;
    await session.set({ [storageKey]: list.slice(-maxMessages) });
  }

  return {
    get messages() {
      return messages;
    },

    async restore() {
      const session = getSessionStorage();
      if (!session) return [];

      const result = await session.get([storageKey]);
      const stored = result?.[storageKey];
      messages = Array.isArray(stored) ? stored.slice(-maxMessages) : [];
      return messages;
    },

    async add(message) {
      messages = [...messages, message].slice(-maxMessages);
      await persist(messages);
      return messages;
    },

    async setAll(list) {
      messages = Array.isArray(list) ? list.slice(-maxMessages) : [];
      await persist(messages);
      return messages;
    },

    async clear() {
      messages = [];
      await persist(messages);
      return messages;
    },

    recent(count = 10) {
      return messages.slice(-count);
    }
  };
}
