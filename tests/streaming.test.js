import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installChromeMock, resetChromeStorage } from './setup/chrome-mock.js';

installChromeMock();

const { apiClient } = await import('../src/background/api-client.js');

function sseResponse(events) {
  const encoder = new TextEncoder();
  const payloads = events.map(event => `data: ${JSON.stringify(event)}\n\n`);
  const chunks = payloads.map(payload => encoder.encode(payload));
  let index = 0;

  return {
    ok: true,
    status: 200,
    headers: new Headers(),
    body: {
      getReader() {
        return {
          read: async () => {
            if (index >= chunks.length) return { done: true, value: undefined };
            return { done: false, value: chunks[index++] };
          }
        };
      }
    },
    text: async () => payloads.join('')
  };
}

function geminiStream(chunks) {
  return sseResponse(
    chunks.map(text => ({ candidates: [{ content: { parts: [{ text }] } }] }))
  );
}

function groqStream(chunks) {
  return sseResponse(chunks.map(text => ({ choices: [{ delta: { content: text } }] })));
}

beforeEach(() => {
  resetChromeStorage();
  apiClient.currentModelIndex = 0;
  apiClient.abortControllers.clear();
  apiClient.modelStatus = {
    current: 'Flash-Lite',
    rateLimitedUntil: null,
    quotaExhausted: false,
    lastFailure: null
  };
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('streaming responses', () => {
  it('streams chunks from the Gemini SSE endpoint', async () => {
    const fetchMock = vi.fn(async () => geminiStream(['Hello', ' world']));
    vi.stubGlobal('fetch', fetchMock);

    const received = [];
    await apiClient.generateStream('prompt', chunk => received.push(chunk));

    expect(received).toEqual(['Hello', ' world']);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain(':streamGenerateContent');
    expect(String(fetchMock.mock.calls[0][0])).toContain('alt=sse');
  });

  it('streams chunks from the Groq fallback', async () => {
    await chrome.storage.local.set({
      sahayak_credentials: { geminiApiKey: 'gemini-test', groqApiKey: 'groq-test' }
    });
    apiClient.currentModelIndex = 2;
    apiClient.modelStatus.quotaExhausted = true;

    const fetchMock = vi.fn(async (url) => {
      if (String(url).includes('groq.com')) return groqStream(['from ', 'groq']);
      return {
        ok: false,
        status: 429,
        headers: new Headers(),
        text: async () => 'Quota exceeded for this project'
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    const received = [];
    await apiClient.generateStream('prompt', chunk => received.push(chunk));

    expect(received).toEqual(['from ', 'groq']);
  });

  it('falls back to the next model when the first fails before any chunk', async () => {
    const fetchMock = vi.fn(async (url) => {
      if (String(url).includes('flash-lite')) {
        return {
          ok: false,
          status: 503,
          headers: new Headers(),
          text: async () => 'overloaded'
        };
      }
      return geminiStream(['recovered']);
    });
    vi.stubGlobal('fetch', fetchMock);

    const received = [];
    await apiClient.generateStream('prompt', chunk => received.push(chunk));

    expect(received).toEqual(['recovered']);
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('gemini-2.0-flash:'))).toBe(true);
  });

  it('does not duplicate output when the stream fails after chunks were sent', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: new Headers(),
      body: {
        getReader() {
          let sent = false;
          return {
            read: async () => {
              if (sent) throw new Error('connection reset');
              sent = true;
              return {
                done: false,
                value: new TextEncoder().encode(
                  'data: {"candidates":[{"content":{"parts":[{"text":"partial"}]}}]}\n\n'
                )
              };
            }
          };
        }
      },
      text: async () => ''
    }));
    vi.stubGlobal('fetch', fetchMock);

    const received = [];
    await expect(apiClient.generateStream('prompt', chunk => received.push(chunk))).rejects.toThrow();
    expect(received).toEqual(['partial']);
  });

  it('ignores SSE keep alive lines and the DONE marker', () => {
    const event = apiClient.parseSseEvent(': keep alive\ndata: {"a":1}');
    expect(event).toEqual({ a: 1 });
    expect(apiClient.parseSseEvent('data: [DONE]')).toBeNull();
    expect(apiClient.parseSseEvent('data: not json')).toBeNull();
  });

  it('keeps concurrent streams independent', async () => {
    let call = 0;
    const fetchMock = vi.fn(async () => {
      call += 1;
      return geminiStream([`chunk ${call}`]);
    });
    vi.stubGlobal('fetch', fetchMock);

    const first = [];
    const second = [];
    await Promise.all([
      apiClient.generateStream('a', chunk => first.push(chunk)),
      apiClient.generateStream('b', chunk => second.push(chunk))
    ]);

    expect(first).toHaveLength(1);
    expect(second).toHaveLength(1);
    expect(first[0]).not.toBe(second[0]);
  });
});
