import { getLanguageInstruction } from './system-prompts.js';
import { formatTimestamp } from '../../lib/timestamp-parser.js';

export const SUMMARY_JSON_INSTRUCTIONS = `Return ONLY valid JSON with this exact structure:
{
  "tldr": "one line summary, max 500 characters",
  "keyPoints": ["exactly 5 short points, each max 300 characters"],
  "nextSteps": ["up to 5 actionable next steps, each max 200 characters"]
}

Rules:
- No markdown, no code fences, no explanation outside the JSON.
- keyPoints must contain exactly 5 items.
- Keep the writing plain and easy to scan.`;

export const YOUTUBE_JSON_INSTRUCTIONS = `Return ONLY valid JSON with this exact structure:
{
  "tldr": "one line summary, max 500 characters",
  "keyPoints": ["exactly 5 short points, each max 300 characters"],
  "nextSteps": ["up to 5 actionable next steps, each max 200 characters"],
  "chapters": [{ "timestamp": 0, "title": "short chapter title" }]
}

Rules:
- No markdown, no code fences, no explanation outside the JSON.
- keyPoints must contain exactly 5 items.
- chapters must use whole seconds from the transcript and must be in ascending order.
- Only include chapters for moments that actually appear in the transcript.`;

export const DEFAULT_SUMMARY_MAX_CHARS = 15000;

export function buildSummaryPrompt({ title, content, language = 'english', maxChars = DEFAULT_SUMMARY_MAX_CHARS }) {
  const body = String(content || '').slice(0, maxChars);
  return `Summarize the article below for a busy reader.

Article title: ${title || 'Untitled'}
${SUMMARY_JSON_INSTRUCTIONS}
${getLanguageInstruction(language)}

Article content:
${body}`;
}

export function formatTranscriptForPrompt(transcript, maxChars = DEFAULT_SUMMARY_MAX_CHARS) {
  const entries = Array.isArray(transcript) ? transcript : [];
  const lines = entries.map(entry => `[${formatTimestamp(entry.start)}] ${entry.text}`);
  return lines.join('\n').slice(0, maxChars);
}
export function buildYouTubeSummaryPrompt({
  videoTitle,
  transcript,
  language = 'english',
  maxChars = DEFAULT_SUMMARY_MAX_CHARS
}) {
  return `Summarize the YouTube video transcript below for a busy reader.

Video title: ${videoTitle || 'Untitled video'}
${YOUTUBE_JSON_INSTRUCTIONS}
${getLanguageInstruction(language)}

Transcript:
${formatTranscriptForPrompt(transcript, maxChars)}`;
}

