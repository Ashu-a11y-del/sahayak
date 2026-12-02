import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installChromeMock, resetChromeStorage } from './setup/chrome-mock.js';

installChromeMock();

const { apiClient } = await import('../src/background/api-client.js');
const { ErrorCodes } = await import('../src/lib/error-handler.js');

function jsonResponse(body, { status = 200, headers = {} } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(headers),
    json: async () => body,
    text: async () => JSON.stringify(body)
  };
}

function geminiResponse(text) {
  return jsonResponse({ candidates: [{ content: { parts: [{ text }] } }] });
}

function errorResponse(status, body, headers = {}) {
  return {
    ok: false,
    status,
    headers: new Headers(headers),
    json: async () => body,
    text: async () => JSON.stringify(body)
  };
}

beforeEach(() => {
  resetChromeStorage();
  apiClient.currentModelIndex = 0;
  apiClient.abortControllers.clear();
  apiClient.clearCooldowns();
  apiClient.modelStatus = {
    current: 'Flash-Lite',
    rateLimitedUntil: null,
    quotaExhausted: false,
    lastFailure: null
  };
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('model fallback chain', () => {
  it('uses flash-lite first for a text request', async () => {
    const fetchMock = vi.fn(async () => geminiResponse('hello'));
    vi.stubGlobal('fetch', fetchMock);

    const result = await apiClient.generateWithFallback('prompt');

    expect(result).toBe('hello');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toContain('gemini-2.0-flash-lite');
  });

  it('falls back to flash when flash-lite returns a server error', async () => {
    const fetchMock = vi.fn(async (url) => {
      if (String(url).includes('flash-lite')) {
        return errorResponse(503, { error: { message: 'overloaded' } });
      }
      return geminiResponse('from flash');
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await apiClient.generateWithFallback('prompt');

    expect(result).toBe('from flash');
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('gemini-2.0-flash:'))).toBe(true);
  });

  it('does not use the text-only groq fallback for image requests', async () => {
    const fetchMock = vi.fn(async () => errorResponse(500, { error: { message: 'boom' } }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      apiClient.generateWithFallback('prompt', 'data:image/png;base64,AAAA', null, true)
    ).rejects.toThrow();

    const urls = fetchMock.mock.calls.map(([url]) => String(url));
    expect(urls.some((url) => url.includes('groq.com'))).toBe(false);
  });
});

describe('rate limit handling', () => {
  it('retries on 429 and eventually succeeds', async () => {
    let attempts = 0;
    const fetchMock = vi.fn(async () => {
      attempts += 1;
      if (attempts === 1) {
        return errorResponse(429, { error: { message: 'rate limit' } }, { 'Retry-After': '0' });
      }
      return geminiResponse('recovered');
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await apiClient.generateWithFallback('prompt');

    expect(result).toBe('recovered');
    expect(attempts).toBe(2);
  });

  it('surfaces a rate limit error after retries are exhausted', async () => {
    const fetchMock = vi.fn(async () => errorResponse(429, { error: { message: 'rate limit' } }, { 'Retry-After': '0' }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiClient.generateWithFallback('prompt')).rejects.toMatchObject({
      code: ErrorCodes.RATE_LIMITED
    });
  });
});

describe('quota handling', () => {
  it('classifies quota exhaustion separately from rate limiting', async () => {
    const fetchMock = vi.fn(async () => errorResponse(429, { error: { message: 'Quota exceeded for this project' } }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiClient.generateWithFallback('prompt')).rejects.toMatchObject({
      code: ErrorCodes.QUOTA_EXCEEDED
    });
    expect(apiClient.modelStatus.quotaExhausted).toBe(true);
  });

  it('moves to the next model when quota is exhausted', async () => {
    const fetchMock = vi.fn(async (url) => {
      if (String(url).includes('flash-lite')) {
        return errorResponse(429, { error: { message: 'quota exceeded' } });
      }
      return geminiResponse('second model');
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await apiClient.generateWithFallback('prompt');

    expect(result).toBe('second model');
  });
});

describe('timeout handling', () => {
  it('aborts the request and reports a timeout error', async () => {
    const fetchMock = vi.fn(async (_url, options) => {
      return new Promise((resolve, reject) => {
        options.signal.addEventListener('abort', () => {
          const error = new Error('aborted');
          error.name = 'AbortError';
          reject(error);
        });
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    vi.useFakeTimers();

    const promise = apiClient.generateWithFallback('prompt');
    const assertion = expect(promise).rejects.toMatchObject({ code: ErrorCodes.TIMEOUT });
    await vi.advanceTimersByTimeAsync(200000);
    await assertion;

    vi.useRealTimers();
  }, 30000);
});

describe('json validation retry', () => {
  it('repairs invalid JSON with a second call', async () => {
    let attempts = 0;
    const fetchMock = vi.fn(async () => {
      attempts += 1;
      if (attempts === 1) return geminiResponse('not json at all');
      return geminiResponse(JSON.stringify({ answer: 'ok', grounded: true }));
    });
    vi.stubGlobal('fetch', fetchMock);

    const { ChatResponseSchema } = await import('../src/lib/schema-validator.js');
    const result = await apiClient.generateWithFallback('prompt', null, ChatResponseSchema);

    expect(result.answer).toBe('ok');
    expect(attempts).toBe(2);
  });
});

describe('load behaviour', () => {
  it('handles rapid concurrent requests without crashing', async () => {
    const fetchMock = vi.fn(async () => geminiResponse('ok'));
    vi.stubGlobal('fetch', fetchMock);

    const results = await Promise.all(
      Array.from({ length: 25 }, (_, i) => apiClient.generateWithFallback(`prompt ${i}`))
    );

    expect(results).toHaveLength(25);
    expect(results.every((r) => r === 'ok')).toBe(true);
  });

  it('recovers when the first model fails and the second succeeds under rapid load', async () => {
    let liteCalls = 0;
    const fetchMock = vi.fn(async (url) => {
      if (String(url).includes('flash-lite')) {
        liteCalls += 1;
        return errorResponse(429, { error: { message: 'rate limit' } }, { 'Retry-After': '0' });
      }
      return geminiResponse('fallback ok');
    });
    vi.stubGlobal('fetch', fetchMock);

    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) => apiClient.generateWithFallback(`prompt ${i}`))
    );

    expect(results.every((r) => r === 'fallback ok')).toBe(true);
    expect(liteCalls).toBeGreaterThan(0);
  });
});
