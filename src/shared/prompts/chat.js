import { getLanguageInstruction } from './system-prompts.js';
import { matchGroundedMarker } from '../../lib/stream-parser.js';

export const GROUNDED_MARKER = 'GROUNDED';
export const NOT_GROUNDED_MARKER = 'NOT_GROUNDED';
export const NOT_IN_PAGE_PHRASE = 'I cannot find this information on the current page.';

export const GROUNDED_FORMAT_INSTRUCTIONS = `Reply using EXACTLY this format:
LINE 1: GROUNDED or NOT_GROUNDED
LINE 2 ONWARDS: your answer

LINE 1 must be one word on its own line.
Use GROUNDED when the answer comes from the page content.
Use NOT_GROUNDED when the answer is not present on the page.`;

export const DEFAULT_CHAT_MAX_CONTEXT_CHARS = 15000;

export function buildChatPrompt({
  question,
  pageContext,
  history = [],
  language = 'english',
  maxContextChars = DEFAULT_CHAT_MAX_CONTEXT_CHARS
}) {
  const historyText = formatHistory(history);
  const context = String(pageContext || '').slice(0, maxContextChars);

  return `You are Sahayak, a page-grounded AI assistant.

Rules:
- Answer ONLY from the page content provided below.
- Never use outside knowledge, and never guess.
- If the answer is not present on the page, reply exactly: "${NOT_IN_PAGE_PHRASE}"
- If the page is empty or unreadable, reply exactly: "${NOT_IN_PAGE_PHRASE}"
- Keep answers short and concrete. Quote short phrases from the page when useful.
${GROUNDED_FORMAT_INSTRUCTIONS}
${getLanguageInstruction(language)}

Page content:
${context || '(no readable page content)'}

Conversation history:
${historyText || '(no previous messages)'}

Current question: ${String(question || '').trim()}`;
}

export function formatHistory(history) {
  if (!Array.isArray(history)) return '';
  return history
    .filter(entry => entry && (entry.role === 'user' || entry.role === 'assistant') && entry.content)
    .map(entry => `${entry.role === 'user' ? 'User' : 'Assistant'}: ${entry.content}`)
    .join('\n');
}

export function parseGroundedAnswer(raw) {
  const text = String(raw || '');
  const match = text.match(/^\s*([^\r\n]*)\r?\n/);

  if (!match) {
    return { answer: text.trim(), grounded: true };
  }

  const marker = matchGroundedMarker(match[1]);
  if (!marker) {
    return { answer: text.trim(), grounded: true };
  }

  const answer = text.slice(match[0].length).trim();
  return { answer, grounded: marker === 'grounded' };
}
