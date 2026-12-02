import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installChromeMock, resetChromeStorage } from './setup/chrome-mock.js';

installChromeMock();

const { storageManager } = await import('../src/background/storage-manager.js');
const { BUILT_IN_SKILLS, buildBuiltInSkills, isBuiltInSkill } = await import('../src/shared/prompts/skills.js');
const { buildSkillPrompt } = await import('../src/shared/prompts/system-prompts.js');

beforeEach(() => {
  resetChromeStorage();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('built-in skills', () => {
  it('ships the four headline skills from the plan', () => {
    const names = BUILT_IN_SKILLS.map(skill => skill.name);
    expect(names).toContain('Exam notes');
    expect(names).toContain('Explain in Hinglish');
    expect(names).toContain('Reply politely');
    expect(names).toContain('Fill form help');
  });

  it('gives every built-in skill a prompt and a category', () => {
    for (const skill of BUILT_IN_SKILLS) {
      expect(skill.prompt.length).toBeGreaterThan(10);
      expect(['explain', 'translate', 'draft', 'summarize', 'custom']).toContain(skill.category);
    }
  });

  it('marks built-in skills so they can be told apart', () => {
    const built = buildBuiltInSkills();
    expect(built.every(skill => skill.builtIn === true)).toBe(true);
    expect(isBuiltInSkill(built[0])).toBe(true);
    expect(isBuiltInSkill({ id: 'mine', name: 'Mine' })).toBe(false);
  });
});

describe('skill storage', () => {
  it('seeds the built-in skills on the first read', async () => {
    const skills = await storageManager.getSkills();
    expect(skills.length).toBe(BUILT_IN_SKILLS.length);
  });

  it('does not seed the built-in skills twice', async () => {
    await storageManager.getSkills();
    const skills = await storageManager.getSkills();
    expect(skills.length).toBe(BUILT_IN_SKILLS.length);
  });

  it('updates a skill in place instead of duplicating it', async () => {
    const [skill] = await storageManager.getSkills();
    await storageManager.saveSkill({ ...skill, name: 'Renamed' });

    const skills = await storageManager.getSkills();
    expect(skills.filter(entry => entry.id === skill.id)).toHaveLength(1);
    expect(skills.find(entry => entry.id === skill.id).name).toBe('Renamed');
  });

  it('rejects a skill without a prompt', async () => {
    await expect(
      storageManager.saveSkill({
        id: 'bad-skill',
        name: 'Bad',
        description: '',
        prompt: '',
        category: 'custom',
        createdAt: Date.now(),
        updatedAt: Date.now()
      })
    ).rejects.toThrow(/validation failed/i);
  });

  it('deletes a skill by id', async () => {
    const [skill] = await storageManager.getSkills();
    await storageManager.deleteSkill(skill.id);

    const skills = await storageManager.getSkills();
    expect(skills.some(entry => entry.id === skill.id)).toBe(false);
  });
});

describe('skill prompt building', () => {
  it('fills the placeholders with page context, selection and profile', () => {
    const prompt = buildSkillPrompt({
      skill: { prompt: 'Explain {{selection}} from {{pageContext}} for {{profile}}' },
      selection: 'the selection',
      pageContext: 'the page',
      profileContext: 'the profile'
    });

    expect(prompt).toBe('Explain the selection from the page for the profile');
  });

  it('adds a language instruction when the template has no placeholders', () => {
    const prompt = buildSkillPrompt({ skill: { prompt: 'Summarise this' }, language: 'hinglish' });
    expect(prompt).toContain('Hinglish');
  });

  it('keeps a template that already has placeholders unchanged', () => {
    const prompt = buildSkillPrompt({ skill: { prompt: 'Use {{pageContext}}' }, pageContext: 'text' });
    expect(prompt).toBe('Use text');
  });
});
