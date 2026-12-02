import { MAX_ELEMENTS_IN_PROMPT, MAX_ACTION_MAP_CHARS } from '../constants.js';

export function formatActionMapForPrompt(actionMap, limit = MAX_ELEMENTS_IN_PROMPT) {
  if (!actionMap?.elements?.length) {
    return 'No interactive elements were found on this page.';
  }

  const lines = actionMap.elements.slice(0, limit).map(element => {
    const parts = [`id=${element.id}`];
    parts.push(element.elementType || element.tag || 'other');

    if (element.type && element.type !== element.tag) parts.push(`type=${element.type}`);
    if (element.role) parts.push(`role=${element.role}`);

    const label = element.label || element.text || element.placeholder || element.ariaLabel || element.name;
    if (label) parts.push(`label="${String(label).replace(/"/g, '').slice(0, 80)}"`);

    if (element.placeholder && element.placeholder !== label) {
      parts.push(`placeholder="${String(element.placeholder).replace(/"/g, '').slice(0, 60)}"`);
    }

    if (element.options?.length) {
      parts.push(`options=${element.options.slice(0, 8).map(o => String(o).replace(/"/g, '')).join('|')}`);
    }

    if (element.checked) parts.push('checked=true');
    if (element.isSensitive) parts.push(`SENSITIVE(${element.sensitiveReason || 'restricted field'})`);

    return parts.join(' | ');
  });

  const omitted = actionMap.elements.length - Math.min(limit, actionMap.elements.length);
  const footer = omitted > 0 ? `\n...and ${omitted} more elements not shown.` : '';

  const output = lines.join('\n');
  return output.length > MAX_ACTION_MAP_CHARS
    ? `${output.slice(0, MAX_ACTION_MAP_CHARS)}\n...list truncated.`
    : `${output}${footer}`;
}

export function formatPageStateForPrompt(pageState) {
  if (!pageState) return '';

  const title = String(pageState.title || '').slice(0, 60);
  const count = Number(pageState.interactiveCount) || 0;
  const sample = String(pageState.textSample || '').slice(0, 80);

  const parts = [];
  if (title) parts.push(`page "${title}"`);
  if (count) parts.push(`${count} interactive elements`);
  if (sample) parts.push(`visible text: "${sample}"`);

  return parts.length ? ` -> ${parts.join(', ')}` : '';
}

export function formatHistoryForPrompt(history) {
  if (!history?.length) return 'None';

  return history
    .map((entry, index) => {
      const proposal = entry.proposal || {};
      const target = proposal.targetId !== undefined && proposal.targetId !== null ? ` #${proposal.targetId}` : '';
      const value = proposal.value ? ` value="${String(proposal.value).slice(0, 60)}"` : '';
      const outcome = entry.error ? ` -> failed: ${entry.error}` : entry.decision ? ` -> ${entry.decision}` : '';
      const page = formatPageStateForPrompt(entry.result?.pageState);
      return `${index + 1}. ${proposal.action}${target}${value} (${proposal.reason || 'no reason'})${outcome}${page}`;
    })
    .join('\n');
}

export function formatProfileForPrompt(profile) {
  if (!profile) return 'No user profile available.';

  const lines = [];
  if (profile.name) lines.push(`Name: ${profile.name}`);
  if (profile.email) lines.push(`Email: ${profile.email}`);
  if (profile.phone) lines.push(`Phone: ${profile.phone}`);
  if (profile.college) lines.push(`College: ${profile.college}`);
  if (profile.location) lines.push(`Location: ${profile.location}`);
  if (profile.skills?.length) lines.push(`Skills: ${profile.skills.join(', ')}`);
  if (profile.links?.length) {
    lines.push(`Links: ${profile.links.map(link => `${link.label} -> ${link.url}`).join(', ')}`);
  }
  if (profile.preferredTone) lines.push(`Preferred tone: ${profile.preferredTone}`);

  return lines.length ? lines.join('\n') : 'No user profile available.';
}

export function buildAgentPrompt({ task, actionMap, history, profile, stepCount, maxSteps }) {
  return `You are a browser automation agent. Complete the user's task one small step at a time.

TASK: ${task}
STEP: ${stepCount + 1} of ${maxSteps}
PAGE: ${actionMap?.pageTitle || 'unknown'} (${actionMap?.pageUrl || 'unknown'})

USER PROFILE (use it for personal details such as name, college, email, skills):
${formatProfileForPrompt(profile)}

INTERACTIVE ELEMENTS (use only these ids):
${formatActionMapForPrompt(actionMap)}

PREVIOUS STEPS:
${formatHistoryForPrompt(history)}

Return ONLY a JSON object:
{
  "action": "click" | "type" | "select" | "scroll" | "done",
  "targetId": <number from the list above>,
  "value": "<text to type or option to select>",
  "reason": "<one short sentence>"
}

Rules:
- Pick exactly one action per response.
- targetId is required for click, type, select and scroll. Omit it only for "done".
- value is required for type and select, and must be omitted otherwise.
- Never target an element marked SENSITIVE.
- If the task is already complete, return action "done".
- If no listed element can make progress, return action "done" with a reason explaining why.
- Never guess ids that are not listed.`;
}

export function buildFindElementPrompt({ query, actionMap }) {
  return `You help a user locate one specific thing on a web page.

The user is looking for: "${query}"

PAGE: ${actionMap?.pageTitle || 'unknown'} (${actionMap?.pageUrl || 'unknown'})

ELEMENTS ON THE PAGE:
${formatActionMapForPrompt(actionMap)}

Return ONLY a JSON object:
{
  "targetId": <the id of the single best match>,
  "reason": "<one short sentence saying why this matches>"
}

Rules:
- Choose exactly one id from the list above.
- Pick the element that most directly matches what the user asked for.
- Never choose an element marked SENSITIVE.
- If nothing matches, still return the closest id you can find.`;
}
