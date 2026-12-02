import { describe, expect, it } from 'vitest';
import {
  buildChatPrompt,
  parseGroundedAnswer,
  formatHistory,
  NOT_IN_PAGE_PHRASE
} from '../src/shared/prompts/chat.js';
import { createGroundedStreamParser, matchGroundedMarker } from '../src/lib/stream-parser.js';

describe('grounded chat prompt', () => {
  it('grounds the answer in the page content', () => {
    const prompt = buildChatPrompt({
      question: 'What is the price?',
      pageContext: 'The course costs 499 rupees.',
      history: [],
      language: 'english'
    });

    expect(prompt).toContain('499 rupees');
    expect(prompt).toContain('What is the price?');
    expect(prompt).toContain('Answer ONLY from the page content');
    expect(prompt).toContain(NOT_IN_PAGE_PHRASE);
    expect(prompt).toContain('GROUNDED');
  });

  it('includes the conversation history', () => {
    const history = [
      { role: 'user', content: 'first question' },
      { role: 'assistant', content: 'first answer' }
    ];

    const prompt = buildChatPrompt({ question: 'next', pageContext: 'body', history });

    expect(prompt).toContain('User: first question');
    expect(prompt).toContain('Assistant: first answer');
    expect(formatHistory(history)).toContain('User: first question');
  });

  it('truncates the page context', () => {
    const prompt = buildChatPrompt({
      question: 'q',
      pageContext: 'y'.repeat(50000),
      history: [],
      maxContextChars: 500
    });

    expect(prompt.length).toBeLessThan(1500);
  });

  it('handles a missing page context', () => {
    const prompt = buildChatPrompt({ question: 'q', pageContext: '', history: [] });
    expect(prompt).toContain('no readable page content');
  });
});

describe('grounded answer parsing', () => {
  it('detects a grounded answer', () => {
    const parsed = parseGroundedAnswer('GROUNDED\nThe answer is 42.');
    expect(parsed.grounded).toBe(true);
    expect(parsed.answer).toBe('The answer is 42.');
  });

  it('detects an answer that is not on the page', () => {
    const parsed = parseGroundedAnswer('NOT_GROUNDED\nI cannot find this information on the current page.');
    expect(parsed.grounded).toBe(false);
    expect(parsed.answer).toContain('cannot find this information');
  });

  it('defaults to grounded when the marker is missing', () => {
    const parsed = parseGroundedAnswer('Just an answer.');
    expect(parsed.grounded).toBe(true);
    expect(parsed.answer).toBe('Just an answer.');
  });

  it('matches markers written with punctuation', () => {
    expect(matchGroundedMarker('GROUNDED')).toBe('grounded');
    expect(matchGroundedMarker('grounded:')).toBe('grounded');
    expect(matchGroundedMarker('NOT_GROUNDED')).toBe('not_grounded');
    expect(matchGroundedMarker('hello')).toBeNull();
  });
});

describe('grounded stream parser', () => {
  it('holds back the marker and forwards the answer', () => {
    const parser = createGroundedStreamParser();

    expect(parser.push('GROUNDED\n').text).toBe('');
    expect(parser.push('Hello').text).toBe('Hello');
    expect(parser.push(' world').text).toBe(' world');
    expect(parser.grounded).toBe(true);
  });

  it('marks a not grounded stream', () => {
    const parser = createGroundedStreamParser();
    parser.push('NOT_GROUNDED\n');
    expect(parser.push('Nothing here.').text).toBe('Nothing here.');
    expect(parser.grounded).toBe(false);
  });

  it('splits the marker from the answer when the chunk boundary falls inside it', () => {
    const parser = createGroundedStreamParser();

    expect(parser.push('GRO').text).toBe('');
    expect(parser.push('UNDED\nHi').text).toBe('Hi');
  });

  it('flushes text when the response has no marker', () => {
    const parser = createGroundedStreamParser();
    parser.push('Plain answer');
    expect(parser.flush().text).toBe('Plain answer');
    expect(parser.grounded).toBe(true);
  });

  it('releases buffered text if the marker never arrives', () => {
    const parser = createGroundedStreamParser({ maxBufferedChars: 10 });
    const result = parser.push('0123456789ABC');
    expect(result.text).toBe('0123456789ABC');
  });
});
