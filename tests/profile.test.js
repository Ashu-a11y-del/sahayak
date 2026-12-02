import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installChromeMock, resetChromeStorage } from './setup/chrome-mock.js';

installChromeMock();

const { storageManager } = await import('../src/background/storage-manager.js');
const { ProfileSchema } = await import('../src/lib/schema-validator.js');
const { formatProfileForPrompt } = await import('../src/shared/prompts/agent-loop.js');
const { buildDraftReplyPrompt } = await import('../src/shared/prompts/system-prompts.js');

beforeEach(() => {
  resetChromeStorage();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('profile storage', () => {
  it('keeps a valid profile', async () => {
    const profile = await storageManager.saveProfile({
      name: 'Ashu',
      email: 'ashu@example.com',
      phone: '+91 98765 43210',
      college: 'MIT',
      location: 'Pune',
      skills: ['JavaScript', 'React'],
      links: [{ label: 'GitHub', url: 'https://github.com/ashu' }],
      preferredLanguage: 'hinglish',
      preferredTone: 'casual'
    });

    expect(profile.name).toBe('Ashu');
    expect(profile.skills).toEqual(['JavaScript', 'React']);
    expect(profile.preferredTone).toBe('casual');
  });

  it('rejects a link that is not a url', async () => {
    await expect(
      storageManager.saveProfile({ links: [{ label: 'GitHub', url: 'github.com/ashu' }] })
    ).rejects.toThrow(/validation failed/i);
  });

  it('rejects an unknown tone', async () => {
    await expect(storageManager.saveProfile({ preferredTone: 'sarcastic' })).rejects.toThrow();
  });

  it('falls back to the default profile when nothing is stored', async () => {
    const profile = await storageManager.getProfile();
    expect(profile.preferredLanguage).toBe('english');
    expect(profile.preferredTone).toBe('professional');
  });
});

describe('profile schema', () => {
  it('accepts an empty profile', () => {
    const result = ProfileSchema.safeParse({});
    expect(result.success).toBe(true);
  });

  it('rejects a profile with too many skills', () => {
    const result = ProfileSchema.safeParse({ skills: Array.from({ length: 60 }, (_, i) => `skill-${i}`) });
    expect(result.success).toBe(false);
  });
});

describe('profile in prompts', () => {
  it('adds the profile details to the agent prompt context', () => {
    const text = formatProfileForPrompt({
      name: 'Ashu',
      email: 'ashu@example.com',
      college: 'MIT',
      skills: ['JavaScript']
    });

    expect(text).toContain('Name: Ashu');
    expect(text).toContain('Email: ashu@example.com');
    expect(text).toContain('College: MIT');
    expect(text).toContain('Skills: JavaScript');
  });

  it('reports an empty profile clearly', () => {
    expect(formatProfileForPrompt(null)).toBe('No user profile available.');
  });

  it('uses the profile tone in a drafted reply', () => {
    const prompt = buildDraftReplyPrompt({
      text: 'Can you send the notes?',
      profile: { name: 'Ashu', preferredTone: 'casual' }
    });

    expect(prompt).toContain('casual');
    expect(prompt).toContain('Ashu');
  });
});

describe('profile form filling rules', () => {
  it('maps profile keys to the fields it should fill', async () => {
    const { matchProfileField } = await import('../src/content-scripts/form-filler-rules.js');
    expect(matchProfileField('Full name')).toBe('name');
    expect(matchProfileField('Email address')).toBe('email');
    expect(matchProfileField('Mobile number')).toBe('phone');
    expect(matchProfileField('University name')).toBe('college');
    expect(matchProfileField('City')).toBe('location');
    expect(matchProfileField('Technical skills')).toBe('skills');
    expect(matchProfileField('Random field')).toBeNull();
  });

  it('never fills a password field', async () => {
    const { canFillField, profileValueFor } = await import('../src/content-scripts/form-filler-rules.js');
    const password = {
      tagName: 'INPUT',
      type: 'password',
      disabled: false,
      readOnly: false,
      getAttribute: () => null,
      hasAttribute: () => false
    };

    expect(canFillField(password)).toBe(false);
    expect(profileValueFor('name', { name: 'Ashu' })).toBe('Ashu');
  });
});
