import { MessageType } from '../shared/types.js';
import { detectSensitive, descriptorFromElement } from '../lib/element-classifier.js';
import { matchProfileField, profileValueFor, canFillField } from './form-filler-rules.js';

function setNativeValue(element, value) {
  const prototype = Object.getPrototypeOf(element);
  const descriptor = Object.getOwnPropertyDescriptor(prototype, 'value');

  if (descriptor && typeof descriptor.set === 'function') {
    descriptor.set.call(element, value);
    return;
  }
  element.value = value;
}

function hintFor(element) {
  const parts = [
    element.getAttribute('name'),
    element.getAttribute('id'),
    element.getAttribute('placeholder'),
    element.getAttribute('aria-label'),
    element.getAttribute('autocomplete'),
    element.labels?.[0]?.textContent,
    element.closest?.('label')?.textContent
  ];
  return parts.filter(Boolean).join(' ').slice(0, 300);
}

function fillWithProfile(profile) {
  const fields = Array.from(document.querySelectorAll('input, textarea'));
  const filled = [];
  const skipped = [];

  for (const element of fields) {
    const descriptor = descriptorFromElement(element);
    if (detectSensitive(descriptor).sensitive) {
      skipped.push({ reason: 'sensitive', hint: hintFor(element) });
      continue;
    }

    if (!canFillField(element)) continue;

    const key = matchProfileField(hintFor(element));
    if (!key) continue;

    const value = profileValueFor(key, profile);
    if (!value) continue;

    try {
      const field = /** @type {any} */ (element);
      field.focus();
      setNativeValue(field, value);
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('change', { bubbles: true }));
      filled.push({ key, hint: hintFor(element) });
    } catch {
      skipped.push({ reason: 'error', hint: hintFor(element) });
    }
  }

  return { filled, skipped };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === MessageType.FILL_FORM_WITH_PROFILE) {
    try {
      const result = fillWithProfile(message.profile || {});
      sendResponse({ success: true, ...result });
    } catch (error) {
      sendResponse({ success: false, error: error?.message || 'Could not fill the form' });
    }
    return true;
  }
});
