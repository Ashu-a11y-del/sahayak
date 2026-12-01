import {
  BLOCKED_DOMAIN_PATTERNS,
  BLOCKED_URL_PATTERNS,
  SENSITIVE_SCHEMES,
  SELECTORS
} from '../shared/constants.js';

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
    const tag = element.tagName.toLowerCase();
    const type = (element.type || '').toLowerCase();
    const autocomplete = (element.autocomplete || '').toLowerCase();
    const name = (element.name || '').toLowerCase();
    const ariaLabel = (element.getAttribute('aria-label') || '').toLowerCase();
    const placeholder = (element.placeholder || '').toLowerCase();

    if (tag === 'input') {
      if (type === 'password') return true;
      if (autocomplete.includes('current-password') || autocomplete.includes('new-password')) return true;
      if (autocomplete.includes('one-time') || autocomplete.includes('otp')) return true;
      if (autocomplete.startsWith('cc-')) return true;
      if (name.includes('password') || name.includes('pass')) return true;
      if (name.includes('otp') || name.includes('code')) return true;
      if (name.includes('card') || name.includes('cvv') || name.includes('cvc')) return true;
      if (ariaLabel.includes('password') || ariaLabel.includes('otp') || ariaLabel.includes('card')) return true;
      if (placeholder.includes('password') || placeholder.includes('otp') || placeholder.includes('card')) return true;
    }

    if (element.hasAttribute('data-sensitive')) return true;

    return false;
  }

  isConsequentialAction(element) {
    if (!element) return false;
    const tag = element.tagName.toLowerCase();
    const type = (element.type || '').toLowerCase();
    const text = (element.textContent || element.value || element.getAttribute('aria-label') || '').toLowerCase();

    if (tag === 'button' && type === 'submit') return true;
    if (tag === 'input' && type === 'submit') return true;
    if (element.hasAttribute('data-consequential')) return true;

    const consequentialKeywords = ['submit', 'pay', 'send', 'confirm', 'delete', 'remove', 'purchase', 'buy', 'order', 'checkout', 'transfer'];
    return consequentialKeywords.some(kw => text.includes(kw));
  }

  filterSensitiveElements(elements) {
    return elements.map(el => ({
      ...el,
      isSensitive: this.isFieldSensitive(el)
    }));
  }

  validateActionProposal(proposal, actionMap) {
    if (proposal.action === 'done') return { valid: true };

    if (proposal.targetId === undefined || proposal.targetId === null) {
      return { valid: false, reason: 'Missing targetId' };
    }

    const element = actionMap.elements.find(e => e.id === proposal.targetId);
    if (!element) {
      return { valid: false, reason: `Element ${proposal.targetId} not found in action map` };
    }

    if (element.isSensitive && (proposal.action === 'type' || proposal.action === 'select')) {
      return { valid: false, reason: 'Cannot interact with sensitive field' };
    }

    if (this.isConsequentialAction(element)) {
      return { valid: true, requiresExtraConfirm: true };
    }

    return { valid: true };
  }

  shouldBlockPageContext(url) {
    const result = this.isPageBlocked(url);
    return result.blocked;
  }
}

export const safetyGuard = new SafetyGuard();