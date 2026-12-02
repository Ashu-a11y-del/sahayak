import { describe, expect, it } from 'vitest';
import {
  parseTimestamp,
  formatTimestamp,
  buildYouTubeChapterUrl,
  parseChaptersFromText
} from '../src/lib/timestamp-parser.js';
import { YOUTUBE_URL_REGEX } from '../src/shared/constants.js';

describe('timestamp parsing', () => {
  it('parses mm:ss timestamps', () => {
    expect(parseTimestamp('1:05')).toBe(65);
    expect(parseTimestamp('0:00')).toBe(0);
    expect(parseTimestamp('12:34')).toBe(754);
  });

  it('parses hh:mm:ss timestamps', () => {
    expect(parseTimestamp('1:02:05')).toBe(3725);
  });

  it('parses plain seconds', () => {
    expect(parseTimestamp('90')).toBe(90);
    expect(parseTimestamp(90)).toBe(90);
  });

  it('returns null for garbage', () => {
    expect(parseTimestamp('not a time')).toBeNull();
    expect(parseTimestamp('')).toBeNull();
    expect(parseTimestamp(undefined)).toBeNull();
  });

  it('formats timestamps', () => {
    expect(formatTimestamp(65)).toBe('1:05');
    expect(formatTimestamp(3725)).toBe('1:02:05');
    expect(formatTimestamp(0)).toBe('0:00');
    expect(formatTimestamp(-5)).toBe('0:00');
  });

  it('builds a clickable chapter url', () => {
    expect(buildYouTubeChapterUrl('abc12345678', 65)).toBe(
      'https://www.youtube.com/watch?v=abc12345678&t=65'
    );
  });

  it('extracts chapters from timestamped text', () => {
    const chapters = parseChaptersFromText('[0:00] Introduction\n[1:30] Main topic\n[10:05] Wrap up');

    expect(chapters).toHaveLength(3);
    expect(chapters[0].timestamp).toBe(0);
    expect(chapters[1].timestamp).toBe(90);
    expect(chapters[1].title).toBe('Main topic');
    expect(chapters[2].label).toBe('10:05');
  });
});

describe('youtube url detection', () => {
  const urls = [
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s',
    'https://youtu.be/dQw4w9WgXcQ',
    'https://www.youtube.com/embed/dQw4w9WgXcQ',
    'https://www.youtube.com/shorts/dQw4w9WgXcQ',
    'https://www.youtube.com/v/dQw4w9WgXcQ',
    'https://m.youtube.com/watch?v=dQw4w9WgXcQ'
  ];

  for (const url of urls) {
    it(`extracts the video id from ${url}`, () => {
      const match = url.match(YOUTUBE_URL_REGEX);
      expect(match).not.toBeNull();
      expect(match[1]).toBe('dQw4w9WgXcQ');
    });
  }

  it('ignores urls without a video id', () => {
    expect('https://www.youtube.com/'.match(YOUTUBE_URL_REGEX)).toBeNull();
    expect('https://example.com/watch?v=dQw4w9WgXcQ'.match(YOUTUBE_URL_REGEX)).toBeNull();
  });
});
