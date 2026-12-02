const store = new Map();
const sessionStore = new Map();

function makeArea(target) {
  return {
    get(keys, callback) {
      const result = {};
      const list = Array.isArray(keys) ? keys : keys === null || keys === undefined ? [...target.keys()] : [keys];
      for (const key of list) {
        if (target.has(key)) result[key] = target.get(key);
      }
      callback?.(result);
      return Promise.resolve(result);
    },
    set(items, callback) {
      for (const [key, value] of Object.entries(items)) target.set(key, value);
      callback?.();
      return Promise.resolve();
    },
    remove(keys, callback) {
      for (const key of Array.isArray(keys) ? keys : [keys]) target.delete(key);
      callback?.();
      return Promise.resolve();
    },
    clear(callback) {
      target.clear();
      callback?.();
      return Promise.resolve();
    }
  };
}

export function installChromeMock() {
  process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'test-gemini-key';
  process.env.GROQ_API_KEY = process.env.GROQ_API_KEY || 'test-groq-key';

  globalThis.chrome = {
    runtime: {
      sendMessage: async () => undefined,
      onMessage: { addListener() {} },
      onInstalled: { addListener() {} },
      getURL: (path) => `chrome-extension://mock/${path}`,
      lastError: null
    },
    storage: {
      local: makeArea(store),
      session: makeArea(sessionStore)
    },
    tabs: {
      query: async () => [],
      sendMessage: async () => undefined,
      get: async () => ({ id: 1, windowId: 1 }),
      captureVisibleTab: async () => 'data:image/png;base64,'
    },
    windows: { WINDOW_ID_CURRENT: -2 },
    contextMenus: {
      create() {},
      removeAll(callback) {
        callback?.();
      },
      onClicked: { addListener() {} }
    }
  };
}

export function resetChromeStorage() {
  store.clear();
  sessionStore.clear();
}
