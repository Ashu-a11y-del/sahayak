import { describe, expect, it } from 'vitest';
import {
  buildExplainPrompt,
  buildTranslatePrompt,
  buildDraftReplyPrompt,
  buildSkillPrompt,
  resolveTranslationLanguage,
  getLanguageInstruction,
  TRANSLATION_LANGUAGES
} from '../src/shared/prompts/system-prompts.js';

describe('system prompts', () => {
  it('explains the selected text', () => {
    const prompt = buildExplainPrompt({ text: 'Closures capture variables.', language: 'english' });

    expect(prompt).toContain('Closures capture variables.');
    expect(prompt).toContain('Explain');
    expect(prompt).toContain('in English.');
  });

  it('switches the explanation language', () => {
    const prompt = buildExplainPrompt({ text: 'text', language: 'hinglish' });
    expect(prompt).toContain('Hinglish');
  });

  it('translates to the requested language only', () => {
    const prompt = buildTranslatePrompt({ text: 'Hello', targetLang: 'Hindi', language: 'english' });

    expect(prompt).toContain('Translate the following text into Hindi.');
    expect(prompt).toContain('Return only the translation');
    expect(prompt).toContain('Hello');
  });

  it('resolves known translation targets and passes unknown ones through', () => {
    expect(resolveTranslationLanguage('hindi')).toBe('Hindi');
    expect(resolveTranslationLanguage('SPANISH')).toBe('Spanish');
    expect(resolveTranslationLanguage('Klingon')).toBe('Klingon');
    expect(resolveTranslationLanguage(undefined)).toBe('Hinglish');
  });

  it('offers hinglish, hindi and english as translation targets', () => {
    const ids = TRANSLATION_LANGUAGES.map(language => language.id);
    expect(ids).toContain('hinglish');
    expect(ids).toContain('hindi');
    expect(ids).toContain('english');
    expect(ids.length).toBeGreaterThan(3);
  });

  it('drafts a reply using the profile tone and name', () => {
    const prompt = buildDraftReplyPrompt({
      text: 'Can you send the notes?',
      context: 'Email from a classmate',
      profile: { name: 'Ashu', preferredTone: 'casual', skills: ['JavaScript'] },
      language: 'english'
    });

    expect(prompt).toContain('casual');
    expect(prompt).toContain('Ashu');
    expect(prompt).toContain('JavaScript');
    expect(prompt).toContain('Can you send the notes?');
    expect(prompt).toContain('Return only the drafted reply text');
  });

  it('falls back to a professional tone when the profile has none', () => {
    const prompt = buildDraftReplyPrompt({ text: 'Hi', profile: {} });
    expect(prompt).toContain('professional');
  });

  it('fills the skill template placeholders', () => {
    const prompt = buildSkillPrompt({
      skill: { prompt: 'Explain {{selection}} using {{pageContext}} for {{profile}}' },
      selection: 'the selection',
      pageContext: 'the page',
      profileContext: 'the profile'
    });

    expect(prompt).toBe('Explain the selection using the page for the profile');
  });

  it('builds a language instruction for any verb', () => {
    expect(getLanguageInstruction('english', 'Draft')).toBe('Draft in English.');
    expect(getLanguageInstruction('unknown', 'Draft')).toBe('Draft in English.');
  });
});
