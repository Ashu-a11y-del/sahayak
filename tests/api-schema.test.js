import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installChromeMock, resetChromeStorage } from './setup/chrome-mock.js';
import { z } from 'zod';

installChromeMock();

const { apiClient } = await import('../src/background/api-client.js');

beforeEach(() => {
  resetChromeStorage();
  apiClient.clearCooldowns();
  apiClient.currentModelIndex = 0;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('gemini response schema conversion', () => {
  it('converts a flat object', () => {
    const schema = z.object({ answer: z.string(), grounded: z.boolean() });
    expect(apiClient.toGeminiSchema(schema)).toEqual({
      type: 'object',
      properties: { answer: { type: 'string' }, grounded: { type: 'boolean' } },
      required: ['answer', 'grounded']
    });
  });

  it('unwraps a schema that was refined with superRefine', () => {
    const schema = z
      .object({ action: z.enum(['click', 'done']), targetId: z.number().optional() })
      .superRefine(() => {});

    const result = apiClient.toGeminiSchema(schema);
    expect(result.type).toBe('object');
    expect(result.properties.action).toEqual({ type: 'string', enum: ['click', 'done'] });
    expect(result.required).toEqual(['action']);
  });

  it('keeps the item schema of an array', () => {
    const schema = z.object({ points: z.array(z.object({ title: z.string() })) });
    const result = apiClient.toGeminiSchema(schema);

    expect(result.properties.points).toEqual({
      type: 'array',
      items: {
        type: 'object',
        properties: { title: { type: 'string' } },
        required: ['title']
      }
    });
  });

  it('converts nested objects', () => {
    const schema = z.object({ meta: z.object({ count: z.number(), ok: z.boolean() }) });
    const result = apiClient.toGeminiSchema(schema);

    expect(result.properties.meta.type).toBe('object');
    expect(result.properties.meta.properties.count).toEqual({ type: 'number' });
    expect(result.properties.meta.required).toEqual(['count', 'ok']);
  });

  it('keeps optional fields out of the required list', () => {
    const schema = z.object({ needed: z.string(), maybe: z.string().optional() });
    expect(apiClient.toGeminiSchema(schema).required).toEqual(['needed']);
  });

  it('falls back to a string for an unknown schema type', () => {
    expect(apiClient.toGeminiSchema(z.any())).toEqual({ type: 'string' });
  });
});

describe('model cooldowns', () => {
  it('skips a model that is in cooldown', () => {
    apiClient.setModelCooldown(0, 60000, 'rate-limit');
    expect(apiClient.isModelAvailable(0)).toBe(false);
    expect(apiClient.isModelAvailable(1)).toBe(true);
  });

  it('clears every cooldown on request', () => {
    apiClient.setModelCooldown(0, 60000, 'rate-limit');
    apiClient.setModelCooldown(1, 60000, 'quota');
    apiClient.clearCooldowns();
    expect(apiClient.isModelAvailable(0)).toBe(true);
    expect(apiClient.isModelAvailable(1)).toBe(true);
  });

  it('applies the default model from the preferences', () => {
    apiClient.setDefaultModel('gemini-flash');
    expect(apiClient.getCurrentModel().name).toBe('gemini-2.0-flash');

    apiClient.setDefaultModel('groq');
    expect(apiClient.getCurrentModel().name).toBe('llama-3.3-70b-versatile');

    apiClient.setDefaultModel('gemini-flash-lite');
  });

  it('tries the preferred model first', () => {
    apiClient.setDefaultModel('gemini-flash');
    const candidates = apiClient.getModelCandidates(false);
    expect(candidates[0].model.name).toBe('gemini-2.0-flash');
  });
});
