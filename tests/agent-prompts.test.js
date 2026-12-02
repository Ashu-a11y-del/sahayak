import { describe, expect, it } from 'vitest';
import {
  formatActionMapForPrompt,
  formatHistoryForPrompt,
  formatProfileForPrompt,
  buildAgentPrompt,
  buildFindElementPrompt
} from '../src/shared/prompts/agent-loop.js';

const actionMap = {
  pageTitle: 'Internship Application',
  pageUrl: 'https://example.com/apply',
  elements: [
    { id: 1, elementType: 'text-input', tag: 'input', type: 'text', label: 'Full name', placeholder: 'Your full name' },
    { id: 2, elementType: 'button', tag: 'button', type: 'submit', label: 'Submit application' },
    { id: 3, elementType: 'text-input', tag: 'input', type: 'password', label: 'Password', isSensitive: true, sensitiveReason: 'password field' }
  ]
};

describe('formatActionMapForPrompt', () => {
  it('lists every element with its id and type', () => {
    const output = formatActionMapForPrompt(actionMap);
    expect(output).toContain('id=1');
    expect(output).toContain('text-input');
    expect(output).toContain('id=2');
  });

  it('marks sensitive elements', () => {
    expect(formatActionMapForPrompt(actionMap)).toContain('SENSITIVE');
  });

  it('reports when there are no elements', () => {
    expect(formatActionMapForPrompt({ elements: [] })).toMatch(/No interactive elements/i);
    expect(formatActionMapForPrompt(null)).toMatch(/No interactive elements/i);
  });

  it('truncates long lists and says how many were omitted', () => {
    const many = {
      elements: Array.from({ length: 100 }, (_, i) => ({
        id: i + 1,
        elementType: 'button',
        label: `Button ${i + 1}`
      }))
    };
    const output = formatActionMapForPrompt(many, 10);
    expect(output).toContain('id=10');
    expect(output).not.toContain('id=11');
    expect(output).toMatch(/and 90 more/);
  });
});

describe('formatHistoryForPrompt', () => {
  it('reports when there is no history', () => {
    expect(formatHistoryForPrompt([])).toBe('None');
    expect(formatHistoryForPrompt(null)).toBe('None');
  });

  it('formats each prior step', () => {
    const history = [
      { proposal: { action: 'click', targetId: 4, reason: 'open menu' }, decision: 'approve' },
      { proposal: { action: 'type', targetId: 1, value: 'Ashu', reason: 'fill name' }, decision: 'approve' }
    ];
    const output = formatHistoryForPrompt(history);
    expect(output).toContain('click #4');
    expect(output).toContain('type #1');
    expect(output).toContain('value="Ashu"');
  });
});

describe('formatProfileForPrompt', () => {
  it('includes the user details the agent may need', () => {
    const output = formatProfileForPrompt({
      name: 'Ashu',
      college: 'MIT',
      skills: ['JavaScript'],
      links: [{ label: 'GitHub', url: 'https://github.com/x' }],
      preferredTone: 'professional'
    });
    expect(output).toContain('Ashu');
    expect(output).toContain('MIT');
    expect(output).toContain('JavaScript');
    expect(output).toContain('professional');
  });

  it('handles an empty profile', () => {
    expect(formatProfileForPrompt(null)).toMatch(/No user profile/i);
  });
});

describe('buildAgentPrompt', () => {
  it('includes task, step, elements, history and profile', () => {
    const prompt = buildAgentPrompt({
      task: 'Fill the application form',
      actionMap,
      history: [],
      profile: { name: 'Ashu', college: 'MIT' },
      stepCount: 0,
      maxSteps: 20
    });

    expect(prompt).toContain('Fill the application form');
    expect(prompt).toContain('STEP: 1 of 20');
    expect(prompt).toContain('id=1');
    expect(prompt).toContain('Ashu');
    expect(prompt).toContain('Never target an element marked SENSITIVE');
  });

  it('states the schema rules for actions', () => {
    const prompt = buildAgentPrompt({
      task: 'x',
      actionMap,
      history: [],
      profile: null,
      stepCount: 2,
      maxSteps: 20
    });
    expect(prompt).toContain('STEP: 3 of 20');
    expect(prompt).toContain('value is required for type and select');
  });
});

describe('buildFindElementPrompt', () => {
  it('includes the query and the element list', () => {
    const prompt = buildFindElementPrompt({ query: 'the submit button', actionMap });
    expect(prompt).toContain('the submit button');
    expect(prompt).toContain('id=2');
    expect(prompt).toContain('targetId');
  });
});
