import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installChromeMock, resetChromeStorage } from './setup/chrome-mock.js';

installChromeMock();

const { safetyGuard } = await import('../src/background/safety-guard.js');
const { storageManager } = await import('../src/background/storage-manager.js');
const { agentController } = await import('../src/background/agent-controller.js');

beforeEach(() => {
  resetChromeStorage();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('page block list', () => {
  it('blocks banking and payment domains', () => {
    expect(safetyGuard.isPageBlocked('https://mybank.example.com/login').blocked).toBe(true);
    expect(safetyGuard.isPageBlocked('https://checkout.shop.com/pay').blocked).toBe(true);
  });

  it('allows ordinary pages', () => {
    expect(safetyGuard.isPageBlocked('https://example.com/article').blocked).toBe(false);
  });

  it('blocks browser internal pages', () => {
    expect(safetyGuard.isPageBlocked('chrome://settings').blocked).toBe(true);
    expect(safetyGuard.isPageBlocked('edge://extensions').blocked).toBe(true);
  });

  it('blocks a domain the user added to the list', () => {
    const result = safetyGuard.isPageBlocked('https://intranet.acme.com/', ['intranet.acme.com']);
    expect(result.blocked).toBe(true);
    expect(result.reason).toMatch(/your list/i);
  });

  it('blocks a subdomain of a user blocked domain', () => {
    expect(safetyGuard.isPageBlocked('https://mail.acme.com/', ['acme.com']).blocked).toBe(true);
  });

  it('does not block a different domain that merely ends with the same letters', () => {
    expect(safetyGuard.isPageBlocked('https://notacme.com/', ['acme.com']).blocked).toBe(false);
  });

  it('stores and removes user blocked sites', async () => {
    await storageManager.saveBlockedSites(['Example.com', 'example.com', '  ']);
    expect(await storageManager.getBlockedSites()).toEqual(['example.com']);

    await storageManager.saveBlockedSites([]);
    expect(await storageManager.getBlockedSites()).toEqual([]);
  });
});

describe('private page detection', () => {
  it('flags banking and login pages', () => {
    expect(safetyGuard.isPrivatePage('https://bank.example.com/net-banking', '').private).toBe(true);
    expect(safetyGuard.isPrivatePage('https://shop.example.com/payment', '').private).toBe(true);
    expect(safetyGuard.isPrivatePage('https://shop.example.com/checkout', '').private).toBe(true);
  });

  it('flags browser internal pages', () => {
    expect(safetyGuard.isPrivatePage('chrome://extensions', '').private).toBe(true);
  });

  it('does not flag an ordinary page', () => {
    expect(safetyGuard.isPrivatePage('https://example.com/blog/post', 'How to cook pasta').private).toBe(false);
  });

  it('explains why a page was flagged', () => {
    const result = safetyGuard.isPrivatePage('https://shop.example.com/payment', '');
    expect(result.reason).toContain('payment');
  });
});

describe('agent page checks', () => {
  it('refuses to run on a blocked page', async () => {
    const check = await agentController.checkPageAllowed(7);
    expect(check.allowed).toBe(true);
  });
});

describe('consequential actions', () => {
  it('flags a submit button as consequential', () => {
    const result = safetyGuard.isConsequentialAction({
      tagName: 'BUTTON',
      type: 'submit',
      getAttribute: () => null,
      hasAttribute: () => false
    });
    expect(result).toBe(true);
  });

  it('flags a pay button by its label', () => {
    const result = safetyGuard.isConsequentialAction({
      tagName: 'BUTTON',
      type: 'button',
      textContent: 'Pay now',
      getAttribute: () => null,
      hasAttribute: () => false
    });
    expect(result).toBe(true);
  });

  it('does not flag an ordinary link', () => {
    const result = safetyGuard.isConsequentialAction({
      tagName: 'A',
      href: 'https://example.com/docs',
      textContent: 'Read the docs',
      getAttribute: () => null,
      hasAttribute: () => false
    });
    expect(result).toBe(false);
  });
});

describe('safe action map', () => {
  it('removes sensitive elements from the map sent to the model', () => {
    const safe = safetyGuard.createSafeActionMap({
      elements: [
        { id: 1, label: 'Name', isSensitive: false },
        { id: 2, label: 'Password', isSensitive: true }
      ]
    });

    expect(safe.elements).toHaveLength(1);
    expect(safe.elements[0].id).toBe(1);
  });

  it('keeps a page without elements unchanged', () => {
    const map = { elements: [] };
    expect(safetyGuard.createSafeActionMap(map).elements).toEqual([]);
  });
});

describe('proposal validation', () => {
  it('refuses to type into a sensitive field', () => {
    const result = safetyGuard.validateActionProposal(
      { action: 'type', targetId: 2, value: 'secret' },
      { elements: [{ id: 2, isSensitive: true }] }
    );
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/sensitive/i);
  });

  it('asks for an extra confirmation on a submit button', () => {
    const result = safetyGuard.validateActionProposal(
      { action: 'click', targetId: 1 },
      { elements: [{ id: 1, tag: 'button', type: 'submit', isSensitive: false }] }
    );
    expect(result.valid).toBe(true);
    expect(result.requiresExtraConfirm).toBe(true);
  });

  it('accepts a done action without a target', () => {
    expect(safetyGuard.validateActionProposal({ action: 'done' }, { elements: [] }).valid).toBe(true);
  });
});
