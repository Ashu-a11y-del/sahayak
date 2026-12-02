# Sahayak

**Your browser side-panel AI agent — read, understand, see, remember, act with approval.**

[![Release v1.0.0](https://img.shields.io/github/v/release/Ashu-a11y-del/sahayak?label=release&color=2563eb)](https://github.com/Ashu-a11y-del/sahayak/releases/tag/v1.0.0)
[![CI](https://github.com/Ashu-a11y-del/sahayak/actions/workflows/ci.yml/badge.svg)](https://github.com/Ashu-a11y-del/sahayak/actions/workflows/ci.yml)
[![Landing page](https://img.shields.io/badge/landing%20page-ashu--a11y--del.github.io%2Fsahayak-2563eb)](https://ashu-a11y-del.github.io/sahayak/)

Sahayak is a Manifest V3 browser extension (Chrome / Edge) that lives in the side panel and helps
students and professionals work with the web: summarize articles and YouTube videos, chat with the
current page, ask questions about what is on screen, and let an AI agent perform multi-step browser
tasks — with a human approving every single action.

**Install:** download [`sahayak-v1.0.0.zip`](https://github.com/Ashu-a11y-del/sahayak/releases/tag/v1.0.0)
→ unzip → `edge://extensions` (or `chrome://extensions`) → Developer mode → **Load unpacked** → pick
the folder. Then paste your own Gemini API key in **Settings**. No key ships with the release.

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

### Remember & ship (Week 4)
- **Profile memory** — save your name, email, phone, college, location, skills and links once in
  Settings. Draft replies and the agent pick them up automatically, and **Fill form with profile**
  types them into matching fields on the current page (password and card fields are always skipped).
- **One-click skills** — built-in templates for exam notes, Hinglish explanations, polite replies,
  three-line summaries, form help and interview questions. Create your own with `{{pageContext}}`,
  `{{selection}}` and `{{profile}}` placeholders, then export or import them as JSON.
- **Harder safety rails** — banking, payment, checkout and login pages are refused before any AI
  request; pages with a password field are never sent to the model; consequential buttons (Submit,
  Pay, Send, Delete…) need a second confirmation in a modal; the red **Stop** button is always
  visible in the header; you can add your own blocked domains.
- **Public packaging** — release zip, screenshots, landing page and an automated release workflow.

---

## Screenshots

| Side panel | Agent approval | Skills | Settings |
| --- | --- | --- | --- |
| <img src="docs/screenshots/side-panel.svg" alt="Side panel with a page summary" width="220"> | <img src="docs/screenshots/agent-flow.svg" alt="Agent proposal awaiting approval" width="220"> | <img src="docs/screenshots/skills.svg" alt="One-click skills list" width="220"> | <img src="docs/screenshots/settings.svg" alt="Settings with profile memory" width="220"> |

---

## Install

### From the GitHub release (no build tools needed)

1. Download **`sahayak-v1.0.0.zip`** from the [latest release](https://github.com/Ashu-a11y-del/sahayak/releases/latest).
2. Unzip it into a folder you can find again.
3. **Edge**: open `edge://extensions` → enable **Developer mode** → **Load unpacked** → pick the
   unzipped folder. **Chrome**: same steps at `chrome://extensions`.
4. Click the Sahayak toolbar icon, open **Settings** and paste your Gemini API key.

### Build from source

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
  scanner and the safety guard — their values never enter the action map, so they never reach the model.
- **Banking and payment pages are blocked** before any AI call is made, and so are pages that contain
  a password field.
- **Nothing happens without approval.** The agent can only act after you approve a proposal, and
  consequential buttons need a second confirmation.
- **Profile data stays yours.** It is stored locally and is only sent to the AI provider when you use
  it for a reply, a skill or the agent.

---

## Project layout

```
src/
  manifest.json          MV3 manifest
  background/            service worker, api client, storage, safety, agent controller
  content-scripts/       page reader, element scanner, badge overlay, action executor, form filler
  sidepanel/             side panel UI, components, hooks, utils
  lib/                   readability bundle, schema validation, image + text helpers
  shared/                types, constants, prompt templates
tests/                   Vitest suite
docs/                    GitHub Pages landing site and screenshots
```

---

## Contributing

1. Fork the repository and create a branch.
2. Run `npm run lint`, `npm run typecheck` and `npm test` before opening a pull request.
3. Keep prompts in `src/shared/prompts/` and AI-facing JSON validated by `src/lib/schema-validator.js`.
4. Never commit API keys — `.env` and `dist/` are git-ignored.
5. New user-visible strings must be escaped before they reach `innerHTML` — use
   `src/sidepanel/utils/escape.js`.

---

## License

MIT

---

## Links

- **Release v1.0.0** — https://github.com/Ashu-a11y-del/sahayak/releases/tag/v1.0.0
- **Release notes** — [`docs/release-notes-v1.0.0.md`](docs/release-notes-v1.0.0.md)
- **Landing page** — https://ashu-a11y-del.github.io/sahayak/
- **Issue tracker** — https://github.com/Ashu-a11y-del/sahayak/issues
- **Acceptance walkthroughs** — `week1-acceptance.md` … `week4-acceptance.md`
