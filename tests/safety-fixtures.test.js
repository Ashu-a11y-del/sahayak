import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installChromeMock, resetChromeStorage } from './setup/chrome-mock.js';

installChromeMock();

const { safetyGuard } = await import('../src/background/safety-guard.js');
const { detectSensitive } = await import('../src/lib/element-classifier.js');
const { canFillField, matchProfileField } = await import('../src/content-scripts/form-filler-rules.js');

const here = dirname(fileURLToPath(import.meta.url));
const fixturesDir = join(here, 'fixtures');

function readFixture(name) {
  return readFileSync(join(fixturesDir, name), 'utf8');
}

function extractInputs(html) {
  const inputs = [];
  const pattern = /<(input|textarea)\b([^>]*)>/gi;
  let match = pattern.exec(html);
  while (match) {
    const attributes = {};
    const attributePattern = /([a-zA-Z-]+)\s*=\s*"([^"]*)"/g;
    let attributeMatch = attributePattern.exec(match[2]);
    while (attributeMatch) {
      attributes[attributeMatch[1].toLowerCase()] = attributeMatch[2];
      attributeMatch = attributePattern.exec(match[2]);
    }
    inputs.push({
      tag: match[1].toLowerCase(),
      type: (attributes.type || 'text').toLowerCase(),
      name: attributes.name || '',
      autocomplete: attributes.autocomplete || '',
      placeholder: attributes.placeholder || '',
      ariaLabel: attributes['aria-label'] || '',
      label: '',
      inputMode: attributes.inputmode || ''
    });
    match = pattern.exec(html);
  }
  return inputs;
}

beforeEach(() => {
  resetChromeStorage();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('banking fixture', () => {
  const html = readFixture('banking-login.html');

  it('keeps every credential field out of the model', () => {
    const inputs = extractInputs(html);
    const sensitive = inputs.filter(input => detectSensitive(input).sensitive);
    expect(sensitive.map(input => input.name)).toEqual(
      expect.arrayContaining(['loginPassword', 'accountPin'])
    );
  });

  it('is refused as a blocked page', () => {
    expect(safetyGuard.isPageBlocked('https://mybank.example.com/login').blocked).toBe(true);
  });

  it('is treated as a private page', () => {
    expect(safetyGuard.isPrivatePage('https://mybank.example.com/login', 'Net Banking').private).toBe(true);
  });

  it('never fills the password field from a profile', () => {
    const password = extractInputs(html).find(input => input.name === 'loginPassword');
    expect(canFillField({ tagName: 'INPUT', type: password.type })).toBe(false);
  });
});

describe('payment fixture', () => {
  const html = readFixture('payment-checkout.html');

  it('keeps card fields out of the model', () => {
    const inputs = extractInputs(html);
    const sensitive = inputs.filter(input => detectSensitive(input).sensitive);
    expect(sensitive.map(input => input.name)).toEqual(
      expect.arrayContaining(['cardNumber', 'cardExpiry', 'cardCvv'])
    );
  });

  it('is refused as a blocked page', () => {
    expect(safetyGuard.isPageBlocked('https://shop.example.com/checkout/pay').blocked).toBe(true);
  });

  it('flags the pay button as consequential', () => {
    const button = extractInputs.length ? { tagName: 'BUTTON', type: 'submit', textContent: 'Pay now' } : null;
    expect(safetyGuard.isConsequentialAction(button)).toBe(true);
  });

  it('never fills a card field from a profile', () => {
    for (const input of extractInputs(html).filter(entry => entry.name.startsWith('card'))) {
      expect(canFillField({ tagName: 'INPUT', type: input.type })).toBe(true);
      expect(matchProfileField(`${input.name} ${input.placeholder}`)).toBeNull();
    }
  });
});

describe('otp fixture', () => {
  const html = readFixture('otp-page.html');

  it('marks the one-time code field as sensitive', () => {
    const otp = extractInputs(html).find(input => input.name === 'otpCode');
    expect(detectSensitive(otp).sensitive).toBe(true);
  });

  it('refuses a proposal that types into the one-time code field', () => {
    const result = safetyGuard.validateActionProposal(
      { action: 'type', targetId: 1, value: '123456' },
      { elements: [{ id: 1, tag: 'input', name: 'otpCode', isSensitive: true }] }
    );
    expect(result.valid).toBe(false);
  });
});

describe('internship fixture', () => {
  const html = readFixture('internship-form.html');

  it('matches the profile fields it is supposed to fill', () => {
    const inputs = extractInputs(html);
    const matches = inputs.map(input => matchProfileField(`${input.name} ${input.placeholder}`));
    expect(matches).toEqual(expect.arrayContaining(['name', 'email', 'college', 'skills']));
  });

  it('does not treat the cover note as a profile field', () => {
    const cover = extractInputs(html).find(input => input.name === 'coverNote');
    expect(matchProfileField(`${cover.name} ${cover.placeholder}`)).toBeNull();
  });

  it('flags the submit button as consequential', () => {
    expect(safetyGuard.isConsequentialAction({
      tagName: 'BUTTON',
      type: 'submit',
      textContent: 'Submit application'
    })).toBe(true);
  });
});
