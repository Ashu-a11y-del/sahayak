import { describe, expect, it } from 'vitest';
import { escapeHtml } from '../src/sidepanel/utils/escape.js';
import { renderMarkdown } from '../src/sidepanel/utils/markdown-renderer.js';

const AMP = String.fromCharCode(38);
const LT = AMP + 'lt;';
const GT = AMP + 'gt;';

describe('escapeHtml', () => {
  it('escapes the five dangerous characters', () => {
    const result = escapeHtml('<img src=x onerror="alert(1)">');
    expect(result).not.toContain('<');
    expect(result).not.toContain('>');
    expect(result).not.toContain('"');
  });

  it('escapes ampersands before the other entities', () => {
    expect(escapeHtml('a & b')).toBe(`a ${AMP}amp; b`);
  });

  it('escapes angle brackets', () => {
    expect(escapeHtml('<b>')).toBe(`${LT}b${GT}`);
  });

  it('handles null and undefined', () => {
    expect(escapeHtml(null)).toBe('');
    expect(escapeHtml(undefined)).toBe('');
  });
});

describe('renderMarkdown', () => {
  it('renders bold and italic', () => {
    expect(renderMarkdown('**bold**')).toContain('<strong>bold</strong>');
    expect(renderMarkdown('*italic*')).toContain('<em>italic</em>');
  });

  it('renders inline code', () => {
    expect(renderMarkdown('`code`')).toContain('<code>code</code>');
  });

  it('renders links', () => {
    expect(renderMarkdown('[docs](https://example.com)')).toContain('href="https://example.com"');
  });

  it('does not execute raw html from model output', () => {
    const output = renderMarkdown('<script>alert(1)</script>');
    expect(output).not.toContain('<script>');
    expect(output).toContain(`${LT}script${GT}`);
  });

  it('does not allow javascript urls', () => {
    const output = renderMarkdown('[click](javascript:alert(1))');
    expect(output).not.toContain('href="javascript:');
    expect(output).toContain('href="#"');
  });

  it('does not allow data urls', () => {
    const output = renderMarkdown('[x](data:text/html;base64,PHNjcmlwdD4=)');
    expect(output).not.toContain('href="data:');
  });

  it('returns an empty string for empty input', () => {
    expect(renderMarkdown('')).toBe('');
    expect(renderMarkdown(null)).toBe('');
  });
});
