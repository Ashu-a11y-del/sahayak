import { describe, expect, it } from 'vitest';
import { AppError, ErrorCodes, createUserMessage, handleApiError } from '../src/lib/error-handler.js';

describe('handleApiError', () => {
  it('maps 429 to rate limited', () => {
    const error = handleApiError(Object.assign(new Error('too many'), { status: 429 }), 'model');
    expect(error.code).toBe(ErrorCodes.RATE_LIMITED);
    expect(error.statusCode).toBe(429);
  });

  it('maps a quota-shaped 429 to quota exceeded', () => {
    const error = handleApiError(Object.assign(new Error('Quota exceeded for project'), { status: 429 }), 'model');
    expect(error.code).toBe(ErrorCodes.QUOTA_EXCEEDED);
  });

  it('maps a quota-shaped 403 to quota exceeded', () => {
    const error = handleApiError(Object.assign(new Error('RESOURCE_EXHAUSTED: quota'), { status: 403 }), 'model');
    expect(error.code).toBe(ErrorCodes.QUOTA_EXCEEDED);
  });

  it('maps 401 to an invalid api key', () => {
    const error = handleApiError(Object.assign(new Error('nope'), { status: 401 }), 'model');
    expect(error.code).toBe(ErrorCodes.API_KEY_INVALID);
  });

  it('maps 500 to a network error', () => {
    const error = handleApiError(Object.assign(new Error('server'), { status: 500 }), 'model');
    expect(error.code).toBe(ErrorCodes.NETWORK_ERROR);
  });

  it('maps an abort error to a timeout', () => {
    const abort = new Error('aborted');
    abort.name = 'AbortError';
    const error = handleApiError(abort, 'model');
    expect(error.code).toBe(ErrorCodes.TIMEOUT);
  });
});

describe('createUserMessage', () => {
  it('returns a helpful message for each known code', () => {
    expect(createUserMessage(new AppError('x', ErrorCodes.API_KEY_INVALID))).toMatch(/API key/i);
    expect(createUserMessage(new AppError('x', ErrorCodes.RATE_LIMITED))).toMatch(/wait/i);
    expect(createUserMessage(new AppError('x', ErrorCodes.QUOTA_EXCEEDED))).toMatch(/quota/i);
    expect(createUserMessage(new AppError('x', ErrorCodes.TIMEOUT))).toMatch(/timed out/i);
  });

  it('never throws on a non AppError', () => {
    expect(typeof createUserMessage(new Error('raw'))).toBe('string');
  });
});
