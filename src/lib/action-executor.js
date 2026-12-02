import { ActionType } from '../shared/types.js';
import { SELECTORS } from '../shared/constants.js';
import { detectSensitive, descriptorFromElement, descriptorFromRecord } from './element-classifier.js';

export const EXECUTION_ERROR = {
  NO_TARGET: 'NO_TARGET',
  ELEMENT_GONE: 'ELEMENT_GONE',
  ELEMENT_CHANGED: 'ELEMENT_CHANGED',
  ELEMENT_DISABLED: 'ELEMENT_DISABLED',
  ELEMENT_HIDDEN: 'ELEMENT_HIDDEN',
  NOT_EDITABLE: 'NOT_EDITABLE',
  SENSITIVE_FIELD: 'SENSITIVE_FIELD',
  OPTION_NOT_FOUND: 'OPTION_NOT_FOUND',
  UNKNOWN_ACTION: 'UNKNOWN_ACTION'
};

const INTERACTIVE_SELECTOR = SELECTORS.INTERACTIVE.join(', ');
const NON_TYPABLE_INPUT_TYPES = ['checkbox', 'radio', 'button', 'submit', 'reset', 'image', 'file'];

function makeEvent(element, type, init) {
  const view = element?.ownerDocument?.defaultView;
  const EventCtor = view?.Event;
  if (EventCtor) return new EventCtor(type, init);
  return { type, bubbles: Boolean(init?.bubbles), cancelable: Boolean(init?.cancelable) };
}

function isHidden(element) {
  if (typeof element.getBoundingClientRect === 'function') {
    const rect = element.getBoundingClientRect();
    if (rect && (rect.width === 0 || rect.height === 0)) return true;
  }
  const view = element?.ownerDocument?.defaultView;
  if (view?.getComputedStyle) {
    const style = view.getComputedStyle(element);
    if (style && (style.display === 'none' || style.visibility === 'hidden')) return true;
  }
  return false;
}

function isEditable(element) {
  const tag = String(element?.tagName || '').toLowerCase();
  if (tag === 'textarea') return true;
  if (tag === 'input') {
    return !NON_TYPABLE_INPUT_TYPES.includes(String(element.type || '').toLowerCase());
  }
  return element?.isContentEditable === true || element?.contentEditable === 'true';
}

function setFieldValue(element, value) {
  const tag = String(element?.tagName || '').toLowerCase();
  const isContentEditable = element?.isContentEditable === true || element?.contentEditable === 'true';

  if (isContentEditable && tag !== 'input' && tag !== 'textarea') {
    element.textContent = value;
    return;
  }

  const view = element?.ownerDocument?.defaultView;
  const ctor = tag === 'textarea' ? view?.HTMLTextAreaElement : view?.HTMLInputElement;
  const descriptor = ctor?.prototype ? Object.getOwnPropertyDescriptor(ctor.prototype, 'value') : null;

  if (descriptor?.set) {
    descriptor.set.call(element, value);
    return;
  }
  element.value = value;
}

export function isSensitiveTarget(target, element) {
  if (target?.isSensitive) return true;
  if (!element) return false;

  const descriptor = element.tagName ? descriptorFromElement(element) : descriptorFromRecord(element);
  return detectSensitive(descriptor).sensitive;
}

export function verifyTarget(doc, target) {
  if (!target?.selector) {
    return { ok: false, code: EXECUTION_ERROR.NO_TARGET, error: 'This action has no element selector' };
  }

  let element = null;
  try {
    element = doc.querySelector(target.selector);
  } catch {
    return { ok: false, code: EXECUTION_ERROR.ELEMENT_GONE, error: 'This action has an invalid element selector' };
  }

  if (!element) {
    return { ok: false, code: EXECUTION_ERROR.ELEMENT_GONE, error: 'The element is no longer on the page' };
  }

  const expectedTag = String(target.tag || '').toLowerCase();
  const actualTag = String(element.tagName || '').toLowerCase();
  if (expectedTag && actualTag && expectedTag !== actualTag) {
    return {
      ok: false,
      code: EXECUTION_ERROR.ELEMENT_CHANGED,
      error: 'The element changed since the page was scanned'
    };
  }

  if (element.disabled) {
    return { ok: false, code: EXECUTION_ERROR.ELEMENT_DISABLED, error: 'The element is disabled' };
  }

  if (isHidden(element)) {
    return { ok: false, code: EXECUTION_ERROR.ELEMENT_HIDDEN, error: 'The element is not visible' };
  }

  return { ok: true, element };
}

export function applyAction(element, action, target = null) {
  const type = action?.action;

  switch (type) {
    case ActionType.CLICK: {
      if (typeof element.click === 'function') element.click();
      else element.dispatchEvent?.(makeEvent(element, 'click', { bubbles: true, cancelable: true }));
      return { ok: true, detail: 'clicked' };
    }

    case ActionType.TYPE: {
      if (!isEditable(element)) {
        return { ok: false, code: EXECUTION_ERROR.NOT_EDITABLE, error: 'That field cannot be typed into' };
      }
      if (isSensitiveTarget(target, element)) {
        return {
          ok: false,
          code: EXECUTION_ERROR.SENSITIVE_FIELD,
          error: 'That field is restricted and will not be filled'
        };
      }

      const value = String(action.value ?? '');
      setFieldValue(element, value);
      element.dispatchEvent?.(makeEvent(element, 'input', { bubbles: true }));
      element.dispatchEvent?.(makeEvent(element, 'change', { bubbles: true }));
      return { ok: true, detail: 'typed', value };
    }

    case ActionType.SELECT: {
      if (String(element.tagName || '').toLowerCase() !== 'select') {
        return { ok: false, code: EXECUTION_ERROR.NOT_EDITABLE, error: 'That element is not a dropdown' };
      }
      if (isSensitiveTarget(target, element)) {
        return {
          ok: false,
          code: EXECUTION_ERROR.SENSITIVE_FIELD,
          error: 'That field is restricted and will not be changed'
        };
      }

      const wanted = String(action.value ?? '');
      const options = Array.from(element.options || []);
      const match =
        options.find(option => option.value === wanted) ||
        options.find(option => String(option.text || '').trim().toLowerCase() === wanted.trim().toLowerCase());

      if (!match) {
        return {
          ok: false,
          code: EXECUTION_ERROR.OPTION_NOT_FOUND,
          error: `Option "${wanted}" is not available`
        };
      }

      element.value = match.value;
      element.dispatchEvent?.(makeEvent(element, 'input', { bubbles: true }));
      element.dispatchEvent?.(makeEvent(element, 'change', { bubbles: true }));
      return { ok: true, detail: 'selected', value: match.value };
    }

    case ActionType.SCROLL: {
      if (typeof element.scrollIntoView === 'function') {
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return { ok: true, detail: 'scrolled' };
    }

    case ActionType.DONE:
      return { ok: true, detail: 'done' };

    default:
      return { ok: false, code: EXECUTION_ERROR.UNKNOWN_ACTION, error: `Unsupported action "${type}"` };
  }
}

export function capturePageState(doc, options = {}) {
  const maxChars = options.maxChars ?? 400;
  const body = doc?.body;
  const rawText = String(body?.innerText || body?.textContent || '').replace(/\s+/g, ' ').trim();

  let interactiveCount = 0;
  if (typeof doc?.querySelectorAll === 'function') {
    try {
      interactiveCount = doc.querySelectorAll(INTERACTIVE_SELECTOR).length;
    } catch {
      interactiveCount = 0;
    }
  }

  return {
    url: doc?.location?.href || '',
    title: doc?.title || '',
    interactiveCount,
    textSample: rawText.slice(0, maxChars),
    timestamp: Date.now()
  };
}

export async function executeActionInPage({ doc, action, target, settle = null }) {
  if (!action?.action) {
    return { success: false, error: 'No action was supplied', code: EXECUTION_ERROR.UNKNOWN_ACTION };
  }

  if (action.action === ActionType.DONE) {
    return {
      success: true,
      action: action.action,
      targetId: action.targetId ?? null,
      detail: 'done',
      pageState: capturePageState(doc)
    };
  }

  const verification = verifyTarget(doc, target);
  if (!verification.ok) {
    return {
      success: false,
      action: action.action,
      targetId: action.targetId ?? null,
      error: verification.error,
      code: verification.code
    };
  }

  const outcome = applyAction(verification.element, action, target);
  if (!outcome.ok) {
    return {
      success: false,
      action: action.action,
      targetId: action.targetId ?? null,
      error: outcome.error,
      code: outcome.code
    };
  }

  if (settle) {
    await settle();
  }

  return {
    success: true,
    action: action.action,
    targetId: action.targetId ?? null,
    detail: outcome.detail,
    value: outcome.value,
    pageState: capturePageState(doc)
  };
}
