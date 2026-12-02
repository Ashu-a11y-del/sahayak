import { describe, expect, it } from 'vitest';
import {
  ActionProposalSchema,
  ElementSelectionSchema,
  validateTargetExists
} from '../src/lib/schema-validator.js';
import { safetyGuard } from '../src/background/safety-guard.js';

const actionMap = {
  elements: [
    { id: 1, elementType: 'text-input', tag: 'input', type: 'text', label: 'Full name' },
    { id: 2, elementType: 'button', tag: 'button', type: 'submit', label: 'Submit application' },
    { id: 3, elementType: 'text-input', tag: 'input', type: 'password', label: 'Password', isSensitive: true }
  ]
};

describe('ActionProposalSchema', () => {
  it('accepts a click proposal', () => {
    const result = ActionProposalSchema.safeParse({ action: 'click', targetId: 1, reason: 'focus the field' });
    expect(result.success).toBe(true);
  });

  it('rejects a click without targetId', () => {
    const result = ActionProposalSchema.safeParse({ action: 'click', reason: 'focus the field' });
    expect(result.success).toBe(false);
  });

  it('rejects a type proposal without a value', () => {
    const result = ActionProposalSchema.safeParse({ action: 'type', targetId: 1, reason: 'fill it' });
    expect(result.success).toBe(false);
  });

  it('rejects a value on a click proposal', () => {
    const result = ActionProposalSchema.safeParse({ action: 'click', targetId: 1, value: 'x', reason: 'click' });
    expect(result.success).toBe(false);
  });

  it('accepts done without a target', () => {
    const result = ActionProposalSchema.safeParse({ action: 'done', reason: 'task finished' });
    expect(result.success).toBe(true);
  });

  it('rejects an unknown action', () => {
    const result = ActionProposalSchema.safeParse({ action: 'delete', targetId: 1, reason: 'remove' });
    expect(result.success).toBe(false);
  });
});

describe('ElementSelectionSchema', () => {
  it('requires a positive targetId and a reason', () => {
    expect(ElementSelectionSchema.safeParse({ targetId: 2, reason: 'the button' }).success).toBe(true);
    expect(ElementSelectionSchema.safeParse({ targetId: 0, reason: 'the button' }).success).toBe(false);
    expect(ElementSelectionSchema.safeParse({ targetId: 2 }).success).toBe(false);
  });
});

describe('validateTargetExists', () => {
  it('accepts an id present in the action map', () => {
    const result = validateTargetExists(actionMap, 1);
    expect(result.valid).toBe(true);
    expect(result.element.id).toBe(1);
  });

  it('rejects an id that is not in the action map', () => {
    expect(validateTargetExists(actionMap, 99).valid).toBe(false);
  });

  it('rejects a sensitive element', () => {
    expect(validateTargetExists(actionMap, 3).valid).toBe(false);
  });
});

describe('safetyGuard.validateActionProposal', () => {
  it('rejects a proposal targeting a missing element', () => {
    const result = safetyGuard.validateActionProposal({ action: 'click', targetId: 42, reason: 'x' }, actionMap);
    expect(result.valid).toBe(false);
  });

  it('rejects typing into a sensitive field', () => {
    const result = safetyGuard.validateActionProposal({ action: 'type', targetId: 3, value: 'x', reason: 'x' }, actionMap);
    expect(result.valid).toBe(false);
  });

  it('requires extra confirmation for a submit button', () => {
    const result = safetyGuard.validateActionProposal({ action: 'click', targetId: 2, reason: 'x' }, actionMap);
    expect(result.valid).toBe(true);
    expect(result.requiresExtraConfirm).toBe(true);
  });

  it('does not require extra confirmation for an ordinary field', () => {
    const result = safetyGuard.validateActionProposal({ action: 'type', targetId: 1, value: 'Ashu', reason: 'x' }, actionMap);
    expect(result.valid).toBe(true);
    expect(result.requiresExtraConfirm).toBeFalsy();
  });

  it('returns the matched element so the UI can describe it', () => {
    const result = safetyGuard.validateActionProposal({ action: 'click', targetId: 1, reason: 'x' }, actionMap);
    expect(result.element.elementType).toBe('text-input');
  });

  it('treats done as always valid', () => {
    expect(safetyGuard.validateActionProposal({ action: 'done', reason: 'finished' }, actionMap).valid).toBe(true);
  });
});

describe('safetyGuard.isFieldSensitive', () => {
  it('detects sensitive fields from an action map record', () => {
    expect(safetyGuard.isFieldSensitive({ tag: 'input', type: 'password' })).toBe(true);
    expect(safetyGuard.isFieldSensitive({ tag: 'input', type: 'text', name: 'email' })).toBe(false);
  });
});

describe('safetyGuard.createSafeActionMap', () => {
  it('removes sensitive elements before the model sees them', () => {
    const safeMap = safetyGuard.createSafeActionMap(actionMap);

    expect(safeMap.elements).toHaveLength(2);
    expect(safeMap.elements.map(element => element.id)).toEqual([1, 2]);
  });

  it('keeps the rest of the map intact', () => {
    const safeMap = safetyGuard.createSafeActionMap({ ...actionMap, pageTitle: 'Apply' });
    expect(safeMap.pageTitle).toBe('Apply');
  });

  it('returns the map unchanged when there is nothing to hide', () => {
    const safeMap = safetyGuard.createSafeActionMap(null);
    expect(safeMap).toBeNull();
  });

  it('detects a sensitive element even when the flag is missing', () => {
    expect(safetyGuard.isSensitiveElement({ tag: 'input', type: 'password' })).toBe(true);
    expect(safetyGuard.isSensitiveElement({ tag: 'input', type: 'text', name: 'fullName' })).toBe(false);
  });
});
