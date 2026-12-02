import {
  BLOCKED_DOMAIN_PATTERNS,
  BLOCKED_URL_PATTERNS,
  SENSITIVE_SCHEMES
} from '../shared/constants.js';
import {
  descriptorFromElement,
  descriptorFromRecord,
  detectSensitive,
  classifyElement,
  ELEMENT_TYPES
} from '../lib/element-classifier.js';

const CONSEQUENTIAL_KEYWORDS = [
  'submit',
  'pay',
  'send',
  'confirm',
  'delete',
  'remove',
  'purchase',
  'buy',
  'order',
  'checkout',
  'transfer'
];

export class SafetyGuard {
  isPageBlocked(url) {
    try {
      const urlObj = new URL(url);
      if (SENSITIVE_SCHEMES.includes(urlObj.protocol)) {
        return { blocked: true, reason: 'Browser internal page' };
      }
      const hostname = urlObj.hostname.toLowerCase();
      const pathname = urlObj.pathname.toLowerCase();
      for (const pattern of BLOCKED_DOMAIN_PATTERNS) {
        if (pattern.test(hostname)) {
          return { blocked: true, reason: `Blocked domain: ${hostname}` };
        }
      }
      for (const pattern of BLOCKED_URL_PATTERNS) {
        if (pattern.test(pathname)) {
          return { blocked: true, reason: `Blocked URL pattern: ${pathname}` };
        }
      }
      return { blocked: false };
    } catch {
      return { blocked: true, reason: 'Invalid URL' };
    }
  }

  isFieldSensitive(element) {
    if (!element) return false;
    const descriptor = element.tagName ? descriptorFromElement(element) : descriptorFromRecord(element);
    return detectSensitive(descriptor).sensitive;
  }

  isConsequentialAction(element) {
    if (!element) return false;
    const descriptor = element.tagName ? descriptorFromElement(element) : descriptorFromRecord(element);
    const elementType = classifyElement(descriptor);
    const text = [descriptor.text, descriptor.value, descriptor.ariaLabel].filter(Boolean).join(' ');

    if (descriptor.type === 'submit') return true;
    if (descriptor.hasDataSensitive) return true;
    if (elementType === ELEMENT_TYPES.BUTTON && /^(submit|send|apply|continue|next)$/i.test(text.trim())) {
      return true;
    }

    return CONSEQUENTIAL_KEYWORDS.some(keyword => text.includes(keyword));
  }

  filterSensitiveElements(elements) {
    return elements.map(element => {
      const descriptor = descriptorFromRecord(element);
      const sensitivity = detectSensitive(descriptor);
      return {
        ...element,
        isSensitive: sensitivity.sensitive,
        sensitiveReason: sensitivity.reason
      };
    });
  }

  isSensitiveElement(element) {
    if (!element) return false;
    if (element.isSensitive) return true;
    const descriptor = element.tagName ? descriptorFromElement(element) : descriptorFromRecord(element);
    return detectSensitive(descriptor).sensitive;
  }

  createSafeActionMap(actionMap) {
    if (!actionMap?.elements) return actionMap;

    return {
      ...actionMap,
      elements: actionMap.elements.filter(element => !this.isSensitiveElement(element))
    };
  }

  validateActionProposal(proposal, actionMap) {
    if (proposal.action === 'done') return { valid: true };

    if (proposal.targetId === undefined || proposal.targetId === null) {
      return { valid: false, reason: 'Missing targetId' };
    }

    const element = actionMap?.elements?.find(e => e.id === proposal.targetId);
    if (!element) {
      return { valid: false, reason: `Element ${proposal.targetId} not found in action map` };
    }

    if (element.isSensitive && (proposal.action === 'type' || proposal.action === 'select')) {
      return { valid: false, reason: 'Cannot interact with sensitive field' };
    }

    if (this.isConsequentialAction(element)) {
      return { valid: true, requiresExtraConfirm: true, element };
    }

    return { valid: true, element };
  }

  shouldBlockPageContext(url) {
    return this.isPageBlocked(url).blocked;
  }
}

export const safetyGuard = new SafetyGuard();
