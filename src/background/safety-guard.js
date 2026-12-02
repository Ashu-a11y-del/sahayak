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

const PRIVATE_PAGE_KEYWORDS = [
  'login',
  'log in',
  'signin',
  'sign in',
  'banking',
  'net banking',
  'payment',
  'checkout',
  'upi',
  'credit card',
  'debit card',
  'atm',
  'wallet',
  'crypto',
  'account settings',
  'security settings',
  'change password',
  'forgot password',
  'reset password',
  'otp'
];

export class SafetyGuard {
  isPageBlocked(url, userBlockedSites = []) {
    try {
      const urlObj = new URL(url);
      if (SENSITIVE_SCHEMES.includes(urlObj.protocol)) {
        return { blocked: true, reason: 'Browser internal page' };
      }
      const hostname = urlObj.hostname.toLowerCase();
      const pathname = urlObj.pathname.toLowerCase();

      const userMatch = this.matchesUserBlockedSite(hostname, userBlockedSites);
      if (userMatch) {
        return { blocked: true, reason: `Blocked by your list: ${userMatch}` };
      }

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

  matchesUserBlockedSite(hostname, userBlockedSites = []) {
    if (!Array.isArray(userBlockedSites)) return null;

    for (const entry of userBlockedSites) {
      const site = String(entry || '').trim().toLowerCase();
      if (!site) continue;
      if (site === hostname || hostname.endsWith(`.${site}`)) {
        return site;
      }
    }
    return null;
  }

  isPrivatePage(url, pageText = '') {
    try {
      const urlObj = new URL(url);
      if (SENSITIVE_SCHEMES.includes(urlObj.protocol)) {
        return { private: true, reason: 'Browser internal page' };
      }
    } catch {
      return { private: true, reason: 'Invalid URL' };
    }

    const haystack = `${url || ''} ${pageText || ''}`.toLowerCase();
    const match = PRIVATE_PAGE_KEYWORDS.find(keyword => haystack.includes(keyword));
    if (match) {
      return { private: true, reason: `Private page indicator: "${match}"` };
    }

    return { private: false };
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
