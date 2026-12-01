import { MessageType } from '../shared/types.js';
import { SELECTORS, MAX_ACTION_LOGS } from '../shared/constants.js';

let badgeContainer = null;
let currentActionMap = null;
let elementIndex = 0;

function generateSelector(element) {
  if (element.id) {
    return `#${element.id}`;
  }
  const path = [];
  let current = element;
  while (current && current !== document.body) {
    let selector = current.tagName.toLowerCase();
    if (current.className && typeof current.className === 'string') {
      const classes = current.className.trim().split(/\s+/).filter(c => c && !c.startsWith('_') && !c.includes(':'));
      if (classes.length) {
        selector += '.' + classes[0];
      }
    }
    const parent = current.parentElement;
    if (parent) {
      const siblings = Array.from(parent.children).filter(el => el.tagName === current.tagName);
      if (siblings.length > 1) {
        const index = siblings.indexOf(current) + 1;
        selector += `:nth-of-type(${index})`;
      }
    }
    path.unshift(selector);
    current = parent;
    if (path.length > 4) break;
  }
  return path.join(' > ');
}

function isElementVisible(element) {
  const rect = element.getBoundingClientRect();
  const style = window.getComputedStyle(element);
  return rect.width > 0 && rect.height > 0 && 
         style.display !== 'none' && 
         style.visibility !== 'hidden' && 
         style.opacity !== '0';
}

function isInteractive(element) {
  const tag = element.tagName.toLowerCase();
  const type = (element.type || '').toLowerCase();
  const role = element.getAttribute('role') || '';
  
  if (['button', 'a', 'textarea', 'select'].includes(tag)) return true;
  if (tag === 'input' && !['hidden', 'submit', 'button', 'reset', 'image'].includes(type)) return true;
  if (role === 'button' || role === 'checkbox' || role === 'menuitem' || role === 'tab' || role === 'textbox') return true;
  if (element.hasAttribute('onclick') || element.hasAttribute('data-action')) return true;
  if (element.contentEditable === 'true') return true;
  if (element.tabIndex >= 0) return true;
  
  return false;
}

function getElementText(element) {
  const tag = element.tagName.toLowerCase();
  const type = (element.type || '').toLowerCase();
  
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
    if (!isElementVisible(el) || !isInteractive(el)) continue;
    
    const rect = el.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) continue;
    
    const id = ++elementIndex;
    const tag = el.tagName.toLowerCase();
    const type = el.type || '';
    const role = el.getAttribute('role') || '';
    const text = getElementText(el).slice(0, 200);
    const placeholder = el.placeholder || '';
    const value = el.value || '';
    const options = getElementOptions(el);
    const checked = el.checked || false;
    const href = el.href || '';
    const selector_str = generateSelector(el);
    
    elements.push({
      id,
      tag,
      type,
      role,
      text,
      placeholder,
      value,
      options,
      checked,
      href,
      rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height, top: rect.top, left: rect.left, bottom: rect.bottom, right: rect.right },
      selector: selector_str,
      isSensitive: false
    });
  }
  
  return {
    elements,
    pageUrl: window.location.href,
    pageTitle: document.title,
    timestamp: Date.now()
  };
}

function createBadge(element, id) {
  const badge = document.createElement('div');
  badge.className = 'sahayak-badge';
  badge.textContent = id;
  badge.dataset.sahayakId = id;
  badge.style.cssText = `
    position: fixed;
    top: ${element.rect.top - 20}px;
    left: ${element.rect.left - 20}px;
    z-index: 2147483647;
    background: #2563eb;
    color: white;
    font-size: 11px;
    font-weight: bold;
    font-family: system-ui, sans-serif;
    padding: 2px 6px;
    border-radius: 9999px;
    pointer-events: none;
    box-shadow: 0 2px 8px rgba(0,0,0,0.3);
    white-space: nowrap;
  `;
  return badge;
}

function showBadges(actionMap) {
  hideBadges();
  badgeContainer = document.createElement('div');
  badgeContainer.id = 'sahayak-badge-container';
  badgeContainer.style.cssText = 'position: fixed; top: 0; left: 0; width: 100%; height: 100%; pointer-events: none; z-index: 2147483647;';
  document.body.appendChild(badgeContainer);
  
  for (const el of actionMap.elements) {
    const badge = createBadge(el, el.id);
    badgeContainer.appendChild(badge);
  }
}

function hideBadges() {
  if (badgeContainer) {
    badgeContainer.remove();
    badgeContainer = null;
  }
}

function highlightElement(targetId) {
  const badges = document.querySelectorAll('.sahayak-badge');
  badges.forEach(b => {
    b.style.background = '#2563eb';
    b.style.transform = 'scale(1)';
  });
  
  const targetBadge = document.querySelector(`.sahayak-badge[data-sahayak-id="${targetId}"]`);
  if (targetBadge) {
    targetBadge.style.background = '#dc2626';
    targetBadge.style.transform = 'scale(1.5)';
    targetBadge.style.transition = 'all 0.2s ease';
    
    const element = currentActionMap?.elements.find(e => e.id === targetId);
    if (element) {
      window.scrollTo({
        top: element.rect.top - 100,
        left: element.rect.left - 100,
        behavior: 'smooth'
      });
    }
  }
}

function removeHighlight() {
  const badges = document.querySelectorAll('.sahayak-badge');
  badges.forEach(b => {
    b.style.background = '#2563eb';
    b.style.transform = 'scale(1)';
  });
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
        el.focus();
        el.value = value;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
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
      highlightElement(message.targetId);
      sendResponse({ success: true });
      break;
    }
    
    case MessageType.REMOVE_BADGES: {
      hideBadges();
      sendResponse({ success: true });
      break;
    }
    
    case MessageType.FILL_FORM: {
      const results = fillForm(message.fieldMap);
      sendResponse({ results });
      break;
    }
    
    case MessageType.ABORT_AGENT: {
      hideBadges();
      sendResponse({ success: true });
      break;
    }
  }
});

console.log('Sahayak element scanner loaded');