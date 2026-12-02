export const BUILT_IN_SKILL_IDS = [
  'sahayak-exam-notes',
  'sahayak-explain-hinglish',
  'sahayak-reply-politely',
  'sahayak-fill-form',
  'sahayak-summarize-brief',
  'sahayak-interview-questions'
];

export const BUILT_IN_SKILLS = [
  {
    id: 'sahayak-exam-notes',
    name: 'Exam notes',
    description: 'Turn the page into short revision notes with likely exam questions.',
    category: 'summarize',
    prompt: `Create exam revision notes from the page content below.

Use this structure:
1. Key concepts (bullet points)
2. Definitions worth memorising
3. Formulas or facts, if any
4. Likely exam questions with one-line answers

Base everything only on the page content. If the page does not contain enough material, say so.

Page content:
{{pageContext}}`,
    builtIn: true
  },
  {
    id: 'sahayak-explain-hinglish',
    name: 'Explain in Hinglish',
    description: 'Explain the page in simple Hinglish for quick understanding.',
    category: 'explain',
    prompt: `Explain the following content in simple Hinglish (Roman script Hindi mixed with English). Use short sentences and everyday words. Keep it under 250 words.

Content:
{{pageContext}}`,
    builtIn: true
  },
  {
    id: 'sahayak-reply-politely',
    name: 'Reply politely',
    description: 'Draft a polite reply to the selected message using your profile.',
    category: 'draft',
    prompt: `Draft a polite, professional reply to the message below. Use the writer's profile details where they fit naturally.

Profile:
{{profile}}

Message:
{{selection}}

Return only the reply text.`,
    builtIn: true
  },
  {
    id: 'sahayak-fill-form',
    name: 'Fill form help',
    description: 'Work out what to type into the form fields on this page.',
    category: 'custom',
    prompt: `The user wants help filling the form on this page.

Profile:
{{profile}}

Page content:
{{pageContext}}

List the exact values to type into each field, in order, using the profile details. Skip any password, OTP, card or payment field and tell the user to enter those personally. Return a short numbered list.`,
    builtIn: true
  },
  {
    id: 'sahayak-summarize-brief',
    name: 'Summarize in 3 lines',
    description: 'Three-line summary of the page, nothing else.',
    category: 'summarize',
    prompt: `Summarise the page content below in exactly three short bullet points. No preamble, no commentary.

Page content:
{{pageContext}}`,
    builtIn: true
  },
  {
    id: 'sahayak-interview-questions',
    name: 'Interview questions',
    description: 'Generate likely interview questions from the page and the profile.',
    category: 'custom',
    prompt: `Based on the page content and the user's profile, list 8 likely interview questions the user could be asked. Add a one-line hint for how to answer each.

Profile:
{{profile}}

Page content:
{{pageContext}}`,
    builtIn: true
  }
];

export function buildBuiltInSkills() {
  const now = Date.now();
  return BUILT_IN_SKILLS.map(skill => ({
    ...skill,
    createdAt: now,
    updatedAt: now
  }));
}

export function isBuiltInSkill(skill) {
  return Boolean(skill?.builtIn) || BUILT_IN_SKILL_IDS.includes(skill?.id);
}
