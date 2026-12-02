import { MessageType } from '../shared/types.js';
import { SELECTORS, MAX_SCANNED_ELEMENTS } from '../shared/constants.js';
import { descriptorFromElement, analyzeElement } from '../lib/element-classifier.js';
import { BadgeOverlay } from './badge-overlay.js';

let currentActionMap = null;
let elementIndex = 0;

const overlay = new BadgeOverlay();

function isUnique(selector) {
  try {
    return document.querySelectorAll(selector).length === 1;
  } catch {
    return false;
  }
}

function escapeIdentifier(value) {
  if (window.CSS && typeof window.CSS.escape === 'function') {
    return window.CSS.escape(value);
  }
  return String(value).replace(/([^\w-])/g, '\\$1');
}

function escapeAttributeValue(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function idSelector(element) {
  const id = element.getAttribute('id');
  if (!id) return null;
  const selector = `#${escapeIdentifier(id)}`;
  return isUnique(selector) ? selector : null;
}

function nameSelector(element) {
  const name = element.getAttribute('name');
  if (!name) return null;
  const selector = `${element.tagName.toLowerCase()}[name="${escapeAttributeValue(name)}"]`;
  return isUnique(selector) ? selector : null;
}

function ariaLabelSelector(element) {
  const label = element.getAttribute('aria-label');
  if (!label) return null;
  const selector = `[aria-label="${escapeAttributeValue(label)}"]`;
  return isUnique(selector) ? selector : null;
}

function dataTestIdSelector(element) {
  const testId = element.getAttribute('data-testid') || element.getAttribute('data-test-id');
  if (!testId) return null;
  const selector = `[data-testid="${escapeAttributeValue(testId)}"]`;
  return isUnique(selector) ? selector : null;
}

function pathSelector(element) {
  const path = [];
  let current = element;
  let depth = 0;

  while (current && current !== document.body && current !== document.documentElement && depth < 6) {
    let segment = current.tagName.toLowerCase();

    const parent = current.parentElement;
    if (parent) {
      const siblings = Array.from(parent.children).filter(el => el.tagName === current.tagName);
      if (siblings.length > 1) {
        segment += `:nth-of-type(${siblings.indexOf(current) + 1})`;
      }
    }

    path.unshift(segment);
    const candidate = path.join(' > ');
    if (isUnique(candidate)) {
      return candidate;
    }

    current = parent;
    depth++;
  }

  return path.join(' > ');
}

function generateSelector(element) {
  return (
    idSelector(element) ||
    dataTestIdSelector(element) ||
    nameSelector(element) ||
    ariaLabelSelector(element) ||
    pathSelector(element)
  );
}

function isElementVisible(element) {
  const rect = element.getBoundingClientRect();
  const style = window.getComputedStyle(element);
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    style.display !== 'none' &&
    style.visibility !== 'hidden' &&
    style.opacity !== '0'
  );
}

function isInteractive(element) {
  const tag = element.tagName.toLowerCase();
  const type = (element.type || '').toLowerCase();
  const role = element.getAttribute('role') || '';

  if (['button', 'a', 'textarea', 'select'].includes(tag)) return true;
  if (tag === 'input' && !['hidden', 'submit', 'button', 'reset', 'image'].includes(type)) return true;
  if (['button', 'checkbox', 'menuitem', 'tab', 'textbox', 'switch', 'searchbox', 'combobox', 'slider'].includes(role)) return true;
  if (element.hasAttribute('onclick') || element.hasAttribute('data-action')) return true;
  if (element.contentEditable === 'true') return true;
  if (element.tabIndex >= 0) return true;

  return false;
}

function getElementText(element) {
  const tag = element.tagName.toLowerCase();

  if (tag === 'input' || tag === 'textarea') {
    return element.value || element.placeholder || element.getAttribute('aria-label') || '';
  }
  if (tag === 'select') {
    const selected = element.options[element.selectedIndex];
    return selected ? selected.text : '';
  }
  if (tag === 'a') {
    return element.textContent.trim() || element.href;
  }
  return element.textContent.trim() || element.getAttribute('aria-label') || element.value || '';
}

function getElementOptions(element) {
  if (element.tagName.toLowerCase() === 'select') {
    return Array.from(element.options).map(o => o.text).filter(t => t);
  }
  return [];
}

function scanElements() {
  elementIndex = 0;
  const elements = [];
  const selector = SELECTORS.INTERACTIVE.join(', ');
  const candidates = document.querySelectorAll(selector);

  for (const el of candidates) {
    if (elements.length >= MAX_SCANNED_ELEMENTS) break;
    if (!isElementVisible(el) || !isInteractive(el)) continue;

    const rect = el.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) continue;

    const descriptor = descriptorFromElement(el);
    const analysis = analyzeElement(descriptor);

    const id = ++elementIndex;
    const options = getElementOptions(el);

    elements.push({
      id,
      tag: descriptor.tag,
      type: descriptor.type,
      role: descriptor.role,
      name: descriptor.name,
      autocomplete: descriptor.autocomplete,
      ariaLabel: descriptor.ariaLabel,
      elementType: analysis.elementType,
      label: analysis.label,
      text: getElementText(el).slice(0, 200),
      placeholder: descriptor.placeholder,
      value: descriptor.value,
      options,
      checked: /** @type {any} */ (el).checked || false,
      href: descriptor.href,
      rect: {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        top: rect.top,
        left: rect.left,
        bottom: rect.bottom,
        right: rect.right
      },
      selector: generateSelector(el),
      isSensitive: analysis.isSensitive,
      sensitiveReason: analysis.sensitiveReason
    });
  }

  return {
    elements,
    pageUrl: window.location.href,
    pageTitle: document.title,
    timestamp: Date.now(),
    truncated: elements.length >= MAX_SCANNED_ELEMENTS
  };
}

async function executeAction(action) {
  const element = currentActionMap?.elements.find(e => e.id === action.targetId);
  if (!element) {
    return { success: false, error: `Element ${action.targetId} not found` };
  }

  const el = document.querySelector(element.selector);
  if (!el) {
    return { success: false, error: 'Element no longer in DOM' };
  }

  try {
    switch (action.action) {
      case 'click':
        el.click();
        break;
      case 'type':
        if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.contentEditable === 'true') {
          el.focus();
          if (el.contentEditable === 'true') {
            el.textContent = action.value;
          } else {
            el.value = action.value;
          }
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }
        break;
      case 'select':
        if (el.tagName === 'SELECT') {
          el.value = action.value;
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }
        break;
      case 'scroll':
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        break;
      case 'done':
        break;
    }

    await new Promise(r => setTimeout(r, 500));

    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

function fillForm(fieldMap) {
  const results = {};
  for (const [selector, value] of Object.entries(fieldMap)) {
    try {
      const el = document.querySelector(selector);
      if (el) {
        const field = /** @type {any} */ (el);
        field.focus();
        field.value = value;
        field.dispatchEvent(new Event('input', { bubbles: true }));
        field.dispatchEvent(new Event('change', { bubbles: true }));
        results[selector] = true;
      } else {
        results[selector] = false;
      }
    } catch {
      results[selector] = false;
    }
  }
  return results;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const { type } = message;

  switch (type) {
    case MessageType.SCAN_ELEMENTS: {
      currentActionMap = scanElements();
      overlay.show(currentActionMap);
      sendResponse(currentActionMap);
      break;
    }

    case MessageType.EXECUTE_ACTION: {
      (async () => {
        const result = await executeAction(message.action);
        sendResponse(result);
      })();
      return true;
    }

    case MessageType.HIGHLIGHT_ELEMENT: {
      const found = overlay.highlight(message.targetId);
      sendResponse({ success: found, targetId: message.targetId });
      break;
    }

    case MessageType.REMOVE_BADGES: {
      overlay.hide();
      sendResponse({ success: true });
      break;
    }

    case MessageType.FILL_FORM: {
      const results = fillForm(message.fieldMap);
      sendResponse({ results });
      break;
    }

    case MessageType.ABORT_AGENT: {
      overlay.hide();
      sendResponse({ success: true });
      break;
    }
  }
});

console.log('Sahayak element scanner loaded');
