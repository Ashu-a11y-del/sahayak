import {
  TRANSLATION_LANGUAGES,
  DEFAULT_TRANSLATION_LANGUAGE
} from '../constants.js';

export { TRANSLATION_LANGUAGES, DEFAULT_TRANSLATION_LANGUAGE };

export const LANGUAGE_INSTRUCTIONS = {
  english: 'Respond in English.',
  hinglish:
    'Respond in Hinglish (Hindi written in English script, keeping technical terms in English).'
};

export function getLanguageInstruction(language, verb = 'Respond') {
  const instruction = LANGUAGE_INSTRUCTIONS[language] || LANGUAGE_INSTRUCTIONS.english;
  return `${verb} ${instruction.replace(/^Respond\s+/, '')}`;
}

export function resolveTranslationLanguage(targetLang) {
  if (!targetLang) {
    const fallback = TRANSLATION_LANGUAGES.find(
      language => language.id === DEFAULT_TRANSLATION_LANGUAGE
    );
    return fallback ? fallback.label : 'English';
  }

  const normalized = String(targetLang).trim().toLowerCase();
  const match = TRANSLATION_LANGUAGES.find(language => language.id === normalized);
  return match ? match.label : String(targetLang).trim();
}

export function buildExplainPrompt({ text, language = 'english' }) {
  return `You are Sahayak, a helpful AI assistant built for students and professionals.

Explain the following text in simple, clear terms. Keep it under 200 words.
If the text is technical, break it down into short bullet points.
${getLanguageInstruction(language, 'Explain the answer')}

Text:
"""${String(text || '').trim()}"""`;
}

export function buildTranslatePrompt({ text, targetLang, language = 'english' }) {
  const target = resolveTranslationLanguage(targetLang);
  return `Translate the following text into ${target}.

Rules:
- Return only the translation, with no preamble, notes, or quotes.
- Keep the meaning, tone, and formatting of the original.
- If a term has no natural translation, keep the original term in parentheses.
${getLanguageInstruction(language, 'Translate naturally')}

Text:
"""${String(text || '').trim()}"""`;
}

/**
 * @param {{text?: string, context?: string, profile?: any, language?: string, tone?: string}} options
 */
export function buildDraftReplyPrompt({
  text,
  context = '',
  profile = {},
  language = 'english',
  tone
}) {
  const resolvedTone = tone || profile.preferredTone || 'professional';
  const name = profile.name ? `The user is ${profile.name}.` : '';
  const college = profile.college ? `They study/work at ${profile.college}.` : '';
  const skills = Array.isArray(profile.skills) && profile.skills.length
    ? `Their skills: ${profile.skills.join(', ')}.`
    : '';

  return `Draft a ${resolvedTone} reply to the message below.

Context:
${String(context || 'No extra context provided.').trim()}

Message:
"""${String(text || '').trim()}"""

${name}${college}${skills}

Rules:
- Return only the drafted reply text, ready to send.
- Do not add a subject line or any commentary.
${getLanguageInstruction(language, 'Write the reply')}`;
}

export function buildSkillPrompt({ skill, pageContext = '', selection = '', profileContext = '', language = 'english' }) {
  const template = skill.prompt || '';
  const usesPlaceholders = /\{\{(pageContext|selection|profile)\}\}/.test(template);

  let prompt = template;
  prompt = prompt.replace(/\{\{pageContext\}\}/g, pageContext);
  prompt = prompt.replace(/\{\{selection\}\}/g, selection);
  prompt = prompt.replace(/\{\{profile\}\}/g, profileContext);

  if (!usesPlaceholders) {
    prompt = `${prompt}\n\n${getLanguageInstruction(language, 'Write the answer')}`;
  }

  return prompt;
}
