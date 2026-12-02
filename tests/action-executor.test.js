import { describe, expect, it } from 'vitest';
import {
  EXECUTION_ERROR,
  applyAction,
  capturePageState,
  executeActionInPage,
  verifyTarget
} from '../src/lib/action-executor.js';
import { createDocument, createElement } from './setup/fake-dom.js';

describe('verifyTarget', () => {
  it('accepts an element that is still on the page', () => {
    const input = createElement({ tag: 'input', type: 'text' });
    const doc = createDocument({ '#name': input });

    const result = verifyTarget(doc, { selector: '#name', tag: 'input' });

    expect(result.ok).toBe(true);
    expect(result.element).toBe(input);
  });

  it('fails when the element is gone', () => {
    const result = verifyTarget(createDocument({}), { selector: '#name', tag: 'input' });

    expect(result.ok).toBe(false);
    expect(result.code).toBe(EXECUTION_ERROR.ELEMENT_GONE);
  });

  it('fails when the selector now points at a different kind of element', () => {
    const doc = createDocument({ '#name': createElement({ tag: 'button' }) });
    const result = verifyTarget(doc, { selector: '#name', tag: 'input' });

    expect(result.ok).toBe(false);
    expect(result.code).toBe(EXECUTION_ERROR.ELEMENT_CHANGED);
  });

  it('fails when the element is disabled', () => {
    const doc = createDocument({ '#name': createElement({ tag: 'input', disabled: true }) });
    const result = verifyTarget(doc, { selector: '#name', tag: 'input' });

    expect(result.ok).toBe(false);
    expect(result.code).toBe(EXECUTION_ERROR.ELEMENT_DISABLED);
  });

  it('fails when the element is not visible', () => {
    const doc = createDocument({
      '#name': createElement({ tag: 'input', rect: { width: 0, height: 0, top: 0, left: 0 } })
    });
    const result = verifyTarget(doc, { selector: '#name', tag: 'input' });

    expect(result.ok).toBe(false);
    expect(result.code).toBe(EXECUTION_ERROR.ELEMENT_HIDDEN);
  });
});

describe('applyAction', () => {
  it('clicks an element', () => {
    const button = createElement({ tag: 'button' });
    const result = applyAction(button, { action: 'click' });

    expect(result.ok).toBe(true);
    expect(button.clicked).toBe(true);
  });

  it('types a value and notifies the page', () => {
    const input = createElement({ tag: 'input', type: 'text' });
    const result = applyAction(input, { action: 'type', value: 'Ashu' });

    expect(result.ok).toBe(true);
    expect(input.value).toBe('Ashu');
    expect(input.events).toContain('input');
    expect(input.events).toContain('change');
  });

  it('refuses to type into a sensitive field', () => {
    const password = createElement({ tag: 'input', type: 'password' });
    const result = applyAction(password, { action: 'type', value: 'secret' });

    expect(result.ok).toBe(false);
    expect(result.code).toBe(EXECUTION_ERROR.SENSITIVE_FIELD);
    expect(password.value).toBe('');
  });

  it('refuses to type into a field that cannot be edited', () => {
    const checkbox = createElement({ tag: 'input', type: 'checkbox' });
    const result = applyAction(checkbox, { action: 'type', value: 'yes' });

    expect(result.ok).toBe(false);
    expect(result.code).toBe(EXECUTION_ERROR.NOT_EDITABLE);
  });

  it('selects an option by value or by visible text', () => {
    const select = createElement({
      tag: 'select',
      selectOptions: [
        { value: 'remote', text: 'Remote' },
        { value: 'onsite', text: 'On site' }
      ]
    });

    expect(applyAction(select, { action: 'select', value: 'remote' }).ok).toBe(true);
    expect(select.value).toBe('remote');
    expect(select.events).toContain('change');

    expect(applyAction(select, { action: 'select', value: 'On site' }).ok).toBe(true);
    expect(select.value).toBe('onsite');
  });

  it('reports an option that does not exist', () => {
    const select = createElement({ tag: 'select', selectOptions: [{ value: 'remote', text: 'Remote' }] });
    const result = applyAction(select, { action: 'select', value: 'hybrid' });

    expect(result.ok).toBe(false);
    expect(result.code).toBe(EXECUTION_ERROR.OPTION_NOT_FOUND);
  });

  it('scrolls to an element', () => {
    const section = createElement({ tag: 'section' });
    const result = applyAction(section, { action: 'scroll' });

    expect(result.ok).toBe(true);
    expect(section.scrolled).toBe(true);
  });

  it('rejects an unknown action', () => {
    const result = applyAction(createElement({ tag: 'div' }), { action: 'hover' });

    expect(result.ok).toBe(false);
    expect(result.code).toBe(EXECUTION_ERROR.UNKNOWN_ACTION);
  });
});

describe('capturePageState', () => {
  it('describes the page after an action', () => {
    const doc = createDocument({ '#name': createElement({ tag: 'input' }) }, { title: 'Shop', bodyText: 'Buy things' });
    const state = capturePageState(doc);

    expect(state.title).toBe('Shop');
    expect(state.url).toBe('https://example.com/practice');
    expect(state.interactiveCount).toBe(1);
    expect(state.textSample).toBe('Buy things');
  });
});

describe('executeActionInPage', () => {
  it('runs an action and returns the new page state', async () => {
    const input = createElement({ tag: 'input', type: 'text' });
    const doc = createDocument({ '#name': input }, { title: 'Application' });

    const result = await executeActionInPage({
      doc,
      action: { action: 'type', targetId: 3, value: 'Ashu' },
      target: { selector: '#name', tag: 'input' }
    });

    expect(result.success).toBe(true);
    expect(result.action).toBe('type');
    expect(result.targetId).toBe(3);
    expect(result.value).toBe('Ashu');
    expect(result.pageState.title).toBe('Application');
    expect(input.value).toBe('Ashu');
  });

  it('does not touch the page when the element is gone', async () => {
    const doc = createDocument({});

    const result = await executeActionInPage({
      doc,
      action: { action: 'click', targetId: 7 },
      target: { selector: '#missing', tag: 'button' }
    });

    expect(result.success).toBe(false);
    expect(result.code).toBe(EXECUTION_ERROR.ELEMENT_GONE);
    expect(result.pageState).toBeUndefined();
  });

  it('treats done as a successful no-op', async () => {
    const doc = createDocument({});
    const result = await executeActionInPage({ doc, action: { action: 'done' }, target: null });

    expect(result.success).toBe(true);
    expect(result.detail).toBe('done');
    expect(result.pageState).toBeDefined();
  });
});
