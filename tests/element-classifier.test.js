import { describe, expect, it } from 'vitest';
import {
  classifyElement,
  detectSensitive,
  analyzeElement,
  descriptorFromRecord,
  ELEMENT_TYPES
} from '../src/lib/element-classifier.js';

const descriptor = (overrides = {}) => ({
  tag: '',
  type: '',
  role: '',
  name: '',
  autocomplete: '',
  ariaLabel: '',
  placeholder: '',
  label: '',
  text: '',
  value: '',
  href: '',
  inputMode: '',
  hasDataSensitive: false,
  ...overrides
});

describe('classifyElement', () => {
  it('classifies native buttons', () => {
    expect(classifyElement(descriptor({ tag: 'button' }))).toBe(ELEMENT_TYPES.BUTTON);
  });

  it('classifies anchors with href as links', () => {
    expect(classifyElement(descriptor({ tag: 'a', href: 'https://example.com' }))).toBe(ELEMENT_TYPES.LINK);
  });

  it('classifies anchors without href as buttons', () => {
    expect(classifyElement(descriptor({ tag: 'a' }))).toBe(ELEMENT_TYPES.BUTTON);
  });

  it('classifies input types', () => {
    expect(classifyElement(descriptor({ tag: 'input', type: 'checkbox' }))).toBe(ELEMENT_TYPES.CHECKBOX);
    expect(classifyElement(descriptor({ tag: 'input', type: 'radio' }))).toBe(ELEMENT_TYPES.RADIO);
    expect(classifyElement(descriptor({ tag: 'input', type: 'file' }))).toBe(ELEMENT_TYPES.FILE);
    expect(classifyElement(descriptor({ tag: 'input', type: 'range' }))).toBe(ELEMENT_TYPES.SLIDER);
    expect(classifyElement(descriptor({ tag: 'input', type: 'submit' }))).toBe(ELEMENT_TYPES.BUTTON);
    expect(classifyElement(descriptor({ tag: 'input', type: 'text' }))).toBe(ELEMENT_TYPES.TEXT_INPUT);
  });

  it('classifies textarea and select', () => {
    expect(classifyElement(descriptor({ tag: 'textarea' }))).toBe(ELEMENT_TYPES.TEXTAREA);
    expect(classifyElement(descriptor({ tag: 'select' }))).toBe(ELEMENT_TYPES.SELECT);
  });

  it('prefers an explicit role over the tag', () => {
    expect(classifyElement(descriptor({ tag: 'div', role: 'button' }))).toBe(ELEMENT_TYPES.BUTTON);
    expect(classifyElement(descriptor({ tag: 'div', role: 'tab' }))).toBe(ELEMENT_TYPES.TAB);
    expect(classifyElement(descriptor({ tag: 'div', role: 'menuitem' }))).toBe(ELEMENT_TYPES.MENU_ITEM);
    expect(classifyElement(descriptor({ tag: 'div', role: 'switch' }))).toBe(ELEMENT_TYPES.SWITCH);
    expect(classifyElement(descriptor({ tag: 'div', role: 'textbox' }))).toBe(ELEMENT_TYPES.TEXT_INPUT);
  });
});

describe('detectSensitive', () => {
  it('flags password inputs', () => {
    expect(detectSensitive(descriptor({ tag: 'input', type: 'password' })).sensitive).toBe(true);
  });

  it('flags password autocomplete hints', () => {
    expect(detectSensitive(descriptor({ tag: 'input', autocomplete: 'current-password' })).sensitive).toBe(true);
  });

  it('flags otp fields by name', () => {
    expect(detectSensitive(descriptor({ tag: 'input', name: 'otp_code' })).sensitive).toBe(true);
  });

  it('flags card number fields by name', () => {
    expect(detectSensitive(descriptor({ tag: 'input', name: 'cardNumber' })).sensitive).toBe(true);
  });

  it('flags cvv fields', () => {
    expect(detectSensitive(descriptor({ tag: 'input', name: 'cvv' })).sensitive).toBe(true);
  });

  it('flags elements explicitly marked sensitive', () => {
    expect(detectSensitive(descriptor({ tag: 'input', hasDataSensitive: true })).sensitive).toBe(true);
  });

  it('flags sensitive hints on inputs', () => {
    expect(detectSensitive(descriptor({ tag: 'input', placeholder: 'Enter your password' })).sensitive).toBe(true);
  });

  it('does not flag ordinary text fields', () => {
    expect(detectSensitive(descriptor({ tag: 'input', type: 'text', name: 'fullname' })).sensitive).toBe(false);
  });

  it('does not flag a textarea mentioning a password in its content', () => {
    expect(detectSensitive(descriptor({ tag: 'textarea', text: 'my password is secret' })).sensitive).toBe(false);
  });
});

describe('analyzeElement', () => {
  it('returns type, label and sensitivity together', () => {
    const result = analyzeElement(
      descriptor({ tag: 'input', type: 'text', placeholder: 'Your full name' })
    );
    expect(result.elementType).toBe(ELEMENT_TYPES.TEXT_INPUT);
    expect(result.label).toBe('Your full name');
    expect(result.isSensitive).toBe(false);
  });
});

describe('descriptorFromRecord', () => {
  it('reads the fields the scanner stores', () => {
    const d = descriptorFromRecord({
      tag: 'INPUT',
      type: 'PASSWORD',
      name: 'Password',
      autocomplete: 'current-password',
      ariaLabel: 'Password'
    });
    expect(d.tag).toBe('input');
    expect(d.type).toBe('password');
    expect(d.autocomplete).toBe('current-password');
    expect(detectSensitive(d).sensitive).toBe(true);
  });
});
