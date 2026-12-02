export function buildVisualQAPrompt(question, language = 'english') {
  const langInstruction = language === 'hinglish'
    ? 'Answer in Hinglish (Hindi written in English script).'
    : 'Answer in English.';

  return `You are a visual question answering assistant. Look at the provided image and answer the user's question accurately.

Rules:
- Base your answer only on what is visible in the image.
- If the image does not contain the answer, say so plainly instead of guessing.
- Keep the answer concise and direct. Use short bullet points when listing several items.
- Describe text, numbers, UI elements, charts, or objects precisely when asked.
- If the image contains sensitive-looking content (passwords, keys, financial data), do not repeat it verbatim.
${langInstruction}

Question: ${question}`;
}

export const VISUAL_QA_SCHEMA_HINT = `Return ONLY valid JSON with:
- answer: your response to the question
- grounded: boolean (true if the answer comes from the image)`;
