import { describe, expect, it } from 'vitest';
import {
  buildSummaryPrompt,
  buildYouTubeSummaryPrompt,
  formatTranscriptForPrompt,
  SUMMARY_JSON_INSTRUCTIONS,
  YOUTUBE_JSON_INSTRUCTIONS
} from '../src/shared/prompts/summarization.js';

describe('summarization prompts', () => {
  it('asks for a TL;DR, exactly 5 key points and next steps', () => {
    const prompt = buildSummaryPrompt({
      title: 'Understanding Web Workers',
      content: 'Web workers run scripts off the main thread.',
      language: 'english'
    });

    expect(prompt).toContain(SUMMARY_JSON_INSTRUCTIONS);
    expect(prompt).toContain('Understanding Web Workers');
    expect(prompt).toContain('Web workers run scripts off the main thread.');
    expect(prompt).toContain('"keyPoints"');
  });

  it('switches the response language', () => {
    const english = buildSummaryPrompt({ title: 'T', content: 'C', language: 'english' });
    const hinglish = buildSummaryPrompt({ title: 'T', content: 'C', language: 'hinglish' });

    expect(english).toContain('Respond in English.');
    expect(hinglish).toContain('Hinglish');
    expect(hinglish).not.toBe(english);
  });

  it('truncates very long articles', () => {
    const prompt = buildSummaryPrompt({
      title: 'Long',
      content: 'x'.repeat(50000),
      language: 'english',
      maxChars: 1000
    });

    expect(prompt.length).toBeLessThan(2000);
  });

  it('formats the transcript with timestamps', () => {
    const transcript = [
      { start: 0, text: 'hello there' },
      { start: 65, text: 'second part' },
      { start: 3725, text: 'later' }
    ];

    const formatted = formatTranscriptForPrompt(transcript);

    expect(formatted).toContain('[0:00] hello there');
    expect(formatted).toContain('[1:05] second part');
    expect(formatted).toContain('[1:02:05] later');
  });

  it('asks for chapters in the YouTube prompt', () => {
    const prompt = buildYouTubeSummaryPrompt({
      videoTitle: 'Intro to Web Workers',
      transcript: [{ start: 0, text: 'welcome' }],
      language: 'english'
    });

    expect(prompt).toContain(YOUTUBE_JSON_INSTRUCTIONS);
    expect(prompt).toContain('Intro to Web Workers');
    expect(prompt).toContain('[0:00] welcome');
    expect(prompt).toContain('chapters');
  });

  it('survives a missing transcript', () => {
    const formatted = formatTranscriptForPrompt(undefined);
    expect(formatted).toBe('');
  });
});
