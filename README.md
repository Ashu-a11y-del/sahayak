# Sahayak

**Your browser side-panel AI agent — read, understand, see, remember, act with approval.**

Sahayak is a Manifest V3 browser extension (Chrome / Edge) that lives in the side panel and helps
students and professionals work with the web: summarize articles and YouTube videos, chat with the
current page, ask questions about what is on screen, and let an AI agent perform multi-step browser
tasks — with a human approving every single action.

---

## Features

### Read (Week 1)
- **Article summary** — Mozilla Readability extracts the article, the model returns a TL;DR, exactly
  5 key points and up to 5 next steps.
- **YouTube summary** — transcript extraction with clickable chapter timestamps.
- **Right-click Explain** — select any text and get a plain-language explanation.
- **English / Hinglish** — switch the response language from the side-panel header; the choice is
  persisted and injected into every prompt.
- **Safe markdown** — all model output is escaped before rendering; `javascript:` and `data:` links
  are blocked.

### Understand (Week 2)
- **Page chat** — answers are grounded in the current page only. When the information is not on the
  page the assistant says so explicitly and the answer is badged **Not in page**.
- **Right-click actions** — Explain, Translate (with a target-language submenu) and Draft Reply.
- **Screenshot Q&A** — capture the visible tab or drag a region, then ask a question about it.
- **Free-tier resilience** — Gemini Flash-Lite → Gemini Flash → Groq fallback, exponential backoff on
  429, quota detection, 30 second request timeout, and a model status badge in the header.

### Act (Week 3)
- **Element scanner** — numbered badges on every interactive element, with a stable, uniqueness-checked
  CSS selector for each.
- **Find It For Me** — describe what you are looking for and the matching element is highlighted.
- **Agent loop** — the agent proposes a strict JSON action, you approve, skip or stop it.
- **Action executor** — click, type, select and scroll, with the element re-checked against the DOM
  before anything happens.
- **Approval gates** — every step waits for a decision, sensitive fields are hidden from the model,
  blocked pages are refused, and consequential buttons are flagged for extra confirmation.
- **Dry run, step limit and kill switch** — rehearse a task, cap it at a number of steps, or stop it
  at any time.
- **Progress that survives** — the run is saved after every step and restored when the browser
  suspends the background worker, so you can approve the next action after a reload.
- **Action log** — every step with its proposal, decision, result and the page state it produced.
- **Practice tasks** — three sample pages in `tests/fixtures/` to rehearse multi-step flows.

---

## Install (developer build)

1. Install Node.js 20 or newer.
2. Clone the repository and install dependencies:

   ```bash
   npm install
   ```

3. (Optional) Pre-fill the AI keys for your build:

   ```bash
   cp .env.example .env
   ```

   `.env` is git-ignored. The build injects `GEMINI_API_KEY` and `GROQ_API_KEY` as the default
   provider keys, so a fresh install works before you open Settings. Skip this step and simply
   paste a key into **Settings** instead.

4. Build the extension:

   ```bash
   npm run build
   ```

5. Load it in the browser:
   - **Edge**: open `edge://extensions`, enable **Developer mode**, click **Load unpacked**, select
     the `dist` folder.
   - **Chrome**: open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, select
     the `dist` folder.
6. Click the Sahayak toolbar icon to open the side panel, then open **Settings** and paste your
   Gemini API key.

### Scripts

| Script | What it does |
| ------ | ------------ |
| `npm run dev` | Rebuild on change (watch mode) |
| `npm run build` | Bundle everything into `dist/` |
| `npm run zip` | Build and package `sahayak-v1.0.0.zip` |
| `npm run lint` | ESLint over `src/` |
| `npm run typecheck` | TypeScript checkJs pass over the JSDoc-annotated source |
| `npm test` | Vitest suite |

---

## Privacy

- **Everything stays local.** API keys, profile, skills and action logs are stored in
  `chrome.storage.local` on your machine only.
- **No keys in the repository.** Build-time keys live in the git-ignored `.env` file and are injected
  into `dist/` only — the source tree never contains a key.
- **No telemetry.** Sahayak never sends usage data anywhere.
- **Only what you ask for is sent.** Page text is truncated to 15k characters before it reaches the AI
  provider, screenshots are compressed below the provider size limit and are never stored.
- **Sensitive fields are blocked.** Password, OTP and card fields are detected and refused by the
  scanner and the safety guard.
- **Banking and payment pages are blocked** before any AI call is made.
- **Nothing happens without approval.** The agent can only act after you approve a proposal.

---

## Project layout

```
src/
  manifest.json          MV3 manifest
  background/            service worker, api client, storage, safety, agent controller
  content-scripts/       page reader, element scanner, badge overlay, screenshot helper
  sidepanel/             side panel UI, components, hooks, utils
  lib/                   readability bundle, schema validation, image + text helpers
  shared/                types, constants, prompt templates
tests/                   Vitest suite
```

---

## Contributing

1. Fork the repository and create a branch.
2. Run `npm run lint`, `npm run typecheck` and `npm test` before opening a pull request.
3. Keep prompts in `src/shared/prompts/` and AI-facing JSON validated by `src/lib/schema-validator.js`.
4. Never commit API keys — `.env` and `dist/` are git-ignored.

---

## License

MIT
