# Changelog

All notable changes to Sahayak are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Phase 0 — Project setup
- Added the MV3 extension skeleton, folder layout, ESLint + Prettier configs and GitHub Actions CI.
- Added `build.js` (esbuild bundler) with `dev`, `build` and `zip` scripts.
- Added `README.md` and this changelog.
- Added `npm run typecheck` with a JSDoc-annotated JavaScript source tree.

### Phase 1 — Week 1: The Eyes
- Background service worker with a message router, storage manager and API-key validation.
- Side panel shell with Summarize, Chat, Screenshot, Agent, Skills and Settings tabs.
- Settings panel for Gemini and Groq keys, preferences and the local profile.
- Language toggle component (English / Hinglish) persisted to storage.
- Context menu with "Explain with Sahayak".
- Bundled Mozilla Readability for article extraction.
- YouTube video id detection and transcript based summarization with chapter timestamps.
- Structured summary prompts (TL;DR, 5 key points, next steps) in `src/shared/prompts/summarization.js`.
- Safe markdown rendering: all output is escaped and unsafe URL schemes are blocked.
- Toast + inline retry error handling, model status badge, request timeout and abort handling.
- Keyboard shortcut `Ctrl+Shift+S` opens the side panel.

### Phase 2 — Week 2: The Brain
- Page chat grounded in the current page, with an explicit "not in page" admission.
- Streaming responses over the Gemini and Groq SSE endpoints.
- Conversation history persisted to `chrome.storage.session` with a 20 message limit.
- Right-click actions: Explain, Translate (target-language submenu) and Draft Reply.
- Screenshot capture (full tab or drag region), compression and visual Q&A.
- Free-tier resilience: Flash-Lite → Flash → Groq fallback, backoff, quota detection.
- Model status indicator, toasts and inline retry in the side panel.

### Phase 3 — Week 3: The Hands
- Element scanner with stable, uniqueness-checked selectors and numbered badges.
- Shared element classifier with sensitive field detection.
- "Find It For Me" flow with highlight-only results.
- Strict JSON action proposals, agent state machine, approve / skip / stop controls and dry-run mode.
- Action executor content script for click, type, select and scroll, with selector
  re-verification and a sensitive-field guard at execution time.
- Page state captured after every step and written to the action log.
- Progress persisted to `chrome.storage.session` after every step and restored when the
  background worker is suspended or the side panel reconnects.
- Configurable max step limit, kill switch that aborts the in-flight model request, and a
  dedicated action log component.
- Safety guard integration: blocked pages are refused before the agent starts, sensitive
  fields are hidden from the model and re-checked before every execution.
- Three practice tasks with fixtures (`tests/fixtures/`) and prompt templates
  (`src/shared/prompts/practice-tasks.js`).
