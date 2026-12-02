import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installChromeMock, resetChromeStorage } from './setup/chrome-mock.js';

installChromeMock();

const { storageManager } = await import('../src/background/storage-manager.js');
const { MessageType } = await import('../src/shared/types.js');
const { STORAGE_KEYS } = await import('../src/shared/constants.js');
const { validate, SummarySchema, ChatResponseSchema, VisualQAResponseSchema } = await import(
  '../src/lib/schema-validator.js'
);

beforeEach(() => {
  resetChromeStorage();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('storage manager', () => {
  it('returns default credentials when nothing is stored', async () => {
    const creds = await storageManager.getCredentials();
    expect(creds).toBeTypeOf('object');
    expect(creds).toHaveProperty('geminiApiKey');
    expect(creds).toHaveProperty('groqApiKey');
  });

  it('returns stored credentials when present', async () => {
    await storageManager.saveCredentials({ geminiApiKey: 'key-123', groqApiKey: 'groq-456' });
    const creds = await storageManager.getCredentials();
    expect(creds.geminiApiKey).toBe('key-123');
    expect(creds.groqApiKey).toBe('groq-456');
  });

  it('merges stored preferences over defaults', async () => {
    await storageManager.savePreferences({ language: 'hinglish' });
    const prefs = await storageManager.getPreferences();
    expect(prefs.language).toBe('hinglish');
    expect(prefs).toHaveProperty('defaultModel');
  });

  it('seeds the built-in skills when nothing is stored', async () => {
    const skills = await storageManager.getSkills();
    expect(skills.length).toBeGreaterThan(0);
    expect(skills.every(skill => skill.name && skill.prompt)).toBe(true);
  });

  it('keeps user skills after the built-in ones are seeded', async () => {
    await storageManager.saveSkill({
      id: 'custom-skill',
      name: 'My skill',
      description: 'test',
      prompt: 'do {{pageContext}}',
      category: 'custom',
      createdAt: Date.now(),
      updatedAt: Date.now()
    });

    const skills = await storageManager.getSkills();
    expect(skills.some(skill => skill.id === 'custom-skill')).toBe(true);
  });

  it('rejects a profile with an invalid link', async () => {
    await expect(
      storageManager.saveProfile({ name: 'Ashu', links: [{ label: 'GitHub', url: 'not-a-url' }] })
    ).rejects.toThrow(/validation failed/i);
  });
});

describe('message type contract', () => {
  it('keeps panel and background message types unique', () => {
    const values = Object.values(MessageType);
    expect(new Set(values).size).toBe(values.length);
  });

  it('defines every type used by the screenshot flow', () => {
    for (const type of [
      'CAPTURE_SCREENSHOT',
      'CAPTURE_VISIBLE_TAB',
      'SCREENSHOT_DATA',
      'SCREENSHOT_REGION_SELECTED',
      'VISUAL_QA',
      'VISUAL_QA_RESULT',
      'VISUAL_QA_ERROR',
      'MODEL_STATUS',
      'GET_MODEL_STATUS'
    ]) {
      expect(MessageType[type], `missing ${type}`).toBeTruthy();
    }
  });
});

describe('response schemas', () => {
  it('accepts a well formed summary', () => {
    const result = validate(SummarySchema, {
      tldr: 'Short summary',
      keyPoints: ['a', 'b', 'c', 'd', 'e'],
      nextSteps: ['do this']
    });
    expect(result.tldr).toBe('Short summary');
  });

  it('rejects a summary that is missing required fields', () => {
    expect(() => validate(SummarySchema, { tldr: 'only this' })).toThrow();
  });

  it('accepts a grounded chat response', () => {
    const result = validate(ChatResponseSchema, { answer: 'Page says so', grounded: true });
    expect(result.grounded).toBe(true);
  });

  it('accepts a visual qa response', () => {
    const result = validate(VisualQAResponseSchema, { answer: 'A red button', grounded: true });
    expect(result.answer).toBe('A red button');
  });
});

describe('storage keys', () => {
  it('exposes the keys the background relies on', () => {
    for (const key of ['CREDENTIALS', 'PREFERENCES', 'PROFILE', 'SKILLS', 'ACTION_LOGS']) {
      expect(STORAGE_KEYS[key], `missing ${key}`).toBeTruthy();
    }
  });
});
