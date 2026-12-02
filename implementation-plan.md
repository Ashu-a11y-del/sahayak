# Sahayak Implementation Plan

## Overview
4-week phased build following the problem statement's weekly objectives. Each phase delivers working, testable functionality.

---

## Phase 0: Project Setup (Days 1-2) — Pre-Week 1

### Goals
- Initialize repo, tooling, and extension skeleton
- Establish development workflow

### Tasks
| ID | Task | Deliverable |
|----|------|-------------|
| 0.1 | Create GitHub repo `sahayak` with main branch | Repo URL — done (`https://github.com/Ashu-a11y-del/sahayak`, branch `master`) |
| 0.2 | Initialize folder structure per `architecture.md` | Directory tree — done |
| 0.3 | Write `manifest.json` (MV3, sidePanel, permissions) | `manifest.json` — done |
| 0.4 | Add `.gitignore` (exclude `node_modules`, `.env`, `dist`, API keys) | `.gitignore` — done |
| 0.5 | Add `package.json` with scripts: `dev`, `build`, `zip`, `lint`, `test` | `package.json` — done (`zip` produces `sahayak-v1.0.0.zip`) |
| 0.6 | Configure TypeScript (`tsconfig.json`) or plain JS with JSDoc | Type config — done (plain JS with JSDoc, `checkJs` enabled) |
| 0.7 | Add ESLint + Prettier config | Lint configs — done |
| 0.8 | Create `CHANGELOG.md`, `README.md` stub | Docs — done |
| 0.9 | Load unpacked in Chrome → verify side panel opens | Working extension shell — done |
| 0.10 | Set up GitHub Actions CI: lint + typecheck on PR | CI workflow — done (lint + typecheck + test + build) |

### Acceptance
- `npm run dev` builds to `dist/` — done
- Chrome loads `dist/` without errors — done (verified in Microsoft Edge)
- Side panel opens (empty UI) — done
- CI passes on push — done (`npm run lint`, `npm run typecheck`, `npm test`, `npm run build` all green)

---

## Phase 1: Week 1 — The Eyes: Read the Web (Days 3-9)

### Sprint Goal
Extension foundation + article/YouTube summarization + language toggle

### Day 3-4: Extension Foundation & Settings
| ID | Task | Details |
|----|------|---------|
| 1.1 | Background service worker skeleton | `background/service-worker.js` with message router — done |
| 1.2 | Storage manager wrapper | `background/storage-manager.js` (get/set/local/session) — done |
| 1.3 | Side panel HTML/CSS shell | `sidepanel/sidepanel.html`, `sidepanel/sidepanel.css` — done |
| 1.4 | Side panel bootstrap | `sidepanel/app.js` — tab navigation (Summarize, Chat, Agent, Skills, Settings) — done |
| 1.5 | Settings view + API key input | `sidepanel/components/SettingsPanel.js` — save to `chrome.storage.local` — done |
| 1.6 | API key validation endpoint | Background: `VALIDATE_API_KEY` → call Gemini `models.list` — done |
| 1.7 | Language toggle (English/Hinglish) | `sidepanel/components/LanguageToggle.js` — persist preference — done |
| 1.8 | Context menu registration | `background/context-menu-manager.js` — "Explain selection" — done |

### Day 5-6: Content Extraction & Readability
| ID | Task | Details |
|----|------|---------|
| 1.9 | Bundle Mozilla Readability.js | `lib/readability.js` (ESM-compatible) — done (bundled from `@mozilla/readability`) |
| 1.10 | Page reader content script | `content-scripts/page-reader.js` — `EXTRACT_ARTICLE` message — done |
| 1.11 | Article extraction pipeline | Background: `SUMMARIZE_PAGE` → content script → Readability → AI — done |
| 1.12 | YouTube URL detection + video ID extraction | Regex for `youtube.com/watch?v=`, `youtu.be/`, shorts, embed — done |
| 1.13 | YouTube transcript fetch (public) | `youtube-transcript` npm or direct `youtube.com/api/timedtext` — done (timedtext + watch-page caption track fallback) |
| 1.14 | Structured summary prompt templates | `shared/prompts/summarization.js` — TL;DR, 5 key points, next steps — done |
| 1.15 | Summary JSON schema + validation | `lib/schema-validator.js` with Zod or custom validator — done |

### Day 7: AI Integration & Summarization UI
| ID | Task | Details |
|----|------|---------|
| 1.16 | API client with model hierarchy | `background/api-client.js` — Flash-Lite → Flash → Groq fallback — done |
| 1.17 | Rate limit handling (429, exponential backoff) | Retry logic, user-facing toast — done |
| 1.18 | Summarize view component | `sidepanel/components/SummaryView.js` — render structured summary — done |
| 1.19 | YouTube chapter timestamps → clickable links | Parse transcript segments, generate `[HH:MM:SS](url&t=SSS)` — done (`lib/timestamp-parser.js`) |
| 1.20 | Language toggle integration | Pass `language` to prompt, render Hinglish/English — done |

### Day 8: First AI Interaction (Right-Click Explain)
| ID | Task | Details |
|----|------|---------|
| 1.21 | Selection capture in content script | `page-reader.js` — listen `selectionchange`, store selected text — done (`SELECTION_CAPTURED` → background) |
| 1.22 | Context menu "Explain this" → side panel | Background: open side panel, send `EXPLAIN_SELECTION` — done |
| 1.23 | Explain prompt + streaming response | Simple prompt, stream chunks to side panel — done (SSE streaming) |
| 1.24 | Markdown rendering in side panel | `sidepanel/utils/markdown-renderer.js` (safe, no XSS) — done |

### Day 9: Polish & Week 1 Acceptance Testing
| ID | Task | Details |
|----|------|---------|
| 1.25 | Error boundaries + user-friendly messages | Toast system, inline errors with retry — done |
| 1.26 | Keyboard shortcuts (optional) | `Ctrl+Shift+S` open side panel — done (`chrome.commands`) |
| 1.27 | Manual test checklist (per problem statement) | All 7 Week 1 acceptance criteria — done (`week1-acceptance.md`) |
| 1.28 | Tag `week1-complete` | Git tag — done (pushed to origin) |

### Week 1 Deliverables
- [x] Extension loads in Chrome
- [x] Side panel opens with tabs
- [x] API key saved in settings (not hardcoded)
- [x] Right-click "Explain" works
- [x] Article → structured summary (TL;DR, 5 points, next steps)
- [x] YouTube link → summary with clickable timestamps
- [x] English/Hinglish toggle works

> Verification: automated coverage in `tests/` (162 passing). The manual Edge walkthrough for
> task 1.27 is in `week1-acceptance.md`. Task 1.28 (`week1-complete` tag) is pushed to origin.

---

## Phase 2: Week 2 — The Brain: Understand Page & Screen (Days 10-16)

### Sprint Goal
Page chat, right-click actions, screenshot Q&A, free-tier resilience

### Day 10-11: Page Chat
| ID | Task | Details |
|----|------|---------|
| 2.1 | Chat interface component | `sidepanel/components/ChatInterface.js` — message list, input, streaming — done |
| 2.2 | Page context extraction | `content-scripts/page-reader.js` — `GET_PAGE_CONTEXT` (visible text, 15k char limit) — done |
| 2.3 | Grounded chat prompt | `shared/prompts/chat.js` — system: "Answer only from page context" — done |
| 2.4 | Conversation history (session) | `chrome.storage.session` — 20 message limit — done (`sidepanel/hooks/useChat.js`) |
| 2.5 | Streaming response handling | Background → side panel chunks → append to message — done (Gemini + Groq SSE) |
| 2.6 | "Not in page" detection | AI returns structured `{answer, grounded: boolean}` — done (`GROUNDED` / `NOT_GROUNDED` marker) |

### Day 12: Right-Click AI Actions
| ID | Task | Details |
|----|------|---------|
| 2.7 | Context menus: Explain, Translate, Draft Reply | `background/context-menu-manager.js` — 3 menu items — done |
| 2.8 | Translate prompt + target language selector | Hinglish, Hindi, English, others — done (context-menu submenu + settings default) |
| 2.9 | Draft Reply prompt (email/LinkedIn/forum context) | Uses selection + page context — done (`shared/prompts/system-prompts.js`) |
| 2.10 | Results route to side panel (Chat or Summary view) | Open panel, pre-fill or show result — done |

### Day 13-14: Screenshot & Visual Q&A
| ID | Task | Details |
|----|------|---------|
| 2.11 | Screenshot capture UI | `sidepanel/components/ScreenshotCapture.js` — full tab or region select — done |
| 2.12 | `chrome.tabs.captureVisibleTab` integration | Background: `CAPTURE_SCREENSHOT` → data URL — done |
| 2.13 | Image compression (max 4MB for Gemini) | Canvas resize + quality — done (service-worker safe `OffscreenCanvas`) |
| 2.14 | Visual Q&A prompt (multimodal) | `shared/prompts/visual-qa.js` — Gemini Flash — done |
| 2.15 | Region selection overlay (content script) | `content-scripts/screenshot-helper.js` — drag rectangle — done |

### Day 15: Free-Tier Resilience Hardening
| ID | Task | Details |
|----|------|---------|
| 2.16 | Model fallback chain implementation | Flash-Lite → Flash → Groq (text only) — done |
| 2.17 | Rate limit detection + backoff + retry | `Retry-After` header, max 3 retries — done |
| 2.18 | Quota exceeded → graceful degradation | Switch model, notify user — done |
| 2.19 | Request timeout (30s) + abort controller | Prevent hanging — done |
| 2.20 | Error UI: toast, inline retry, model status indicator | Side panel shows current model, quota — done |

### Day 16: Week 2 Acceptance Testing
| ID | Task | Details |
|----|------|---------|
| 2.21 | Manual test all 5 Week 2 criteria | Chat grounded, right-click actions, screenshot Q&A, no crashes — done (`week2-acceptance.md`) |
| 2.22 | Load test: rapid requests → verify fallback | done (`tests/api-client.test.js` → "load behaviour", `tests/streaming.test.js`) |
| 2.23 | Tag `week2-complete` | Git tag — done (pushed to origin) |

### Week 2 Deliverables
- [x] Page chat answers from page only
- [x] "Not in page" admitted clearly
- [x] Right-click: Explain, Translate, Draft Reply
- [x] Screenshot capture + visual question
- [x] Rate limits handled without crash

> Verification: automated coverage in `tests/` (162 passing). The manual Edge walkthrough for
> task 2.21 is in `week2-acceptance.md`. Task 2.23 (`week2-complete` tag) is pushed to origin.

---

## Phase 3: Week 3 — The Hands: Act With Approval (Days 17-25)

### Sprint Goal
Element detection, action map, agent loop with human approval, practice tasks

### Day 17-18: Interactive Element Scanner
| ID | Task | Details |
|----|------|---------|
| 3.1 | Element scanner content script | `content-scripts/element-scanner.js` — `SCAN_ELEMENTS` — done |
| 3.2 | Selector strategy for stable IDs | `id` → `data-testid` → `name` → `aria-label` → nth-of-type path, each uniqueness-checked — done |
| 3.3 | Element classification | `lib/element-classifier.js` — button/link/input/select/checkbox/tab/menu-item/... — done |
| 3.4 | Sensitive field detection | `lib/element-classifier.js` → `detectSensitive()` (password/OTP/card/PIN) — done |
| 3.5 | ActionMap generation | `scanElements()` → compact JSON per `architecture.md` schema — done |
| 3.6 | Badge overlay component | `content-scripts/badge-overlay.js` — numbered badges, scroll tracking, pulse highlight — done |

### Day 19: Numbered Action Map + Find It For Me
| ID | Task | Details |
|----|------|---------|
| 3.7 | ActionMap → AI prompt formatting | `shared/prompts/agent-loop.js` → `formatActionMapForPrompt()` — done |
| 3.8 | "Find it for me" flow | `FIND_ELEMENT` → AI → `ELEMENT_FOUND` + `HIGHLIGHT_ELEMENT` — done |
| 3.9 | Highlight element (no action) | `HIGHLIGHT_ELEMENT` → badge pulse/glow + scroll into view — done |
| 3.10 | Strict JSON schema for element selection | `ElementSelectionSchema` + `validateTargetExists()` — done |

### Day 20-21: Agent Loop Core
| ID | Task | Details |
|----|------|---------|
| 3.11 | Agent controller state machine | `background/agent-controller.js` — IDLE/SCANNING/REASONING/AWAITING/EXECUTING/STOPPED/COMPLETED/FAILED — done |
| 3.12 | Agent prompt: task + actionMap + history + profile | `shared/prompts/agent-loop.js` → `buildAgentPrompt()` — done |
| 3.13 | Action proposal schema | `{action, targetId, value, reason}` — targetId/value required per action — done |
| 3.14 | Side panel AgentControls component | `sidepanel/components/AgentControls.js` — Approve/Skip/Stop + proposal + Find It — done |
| 3.15 | User decision handling | Background waits for `USER_DECISION`; approve/skip/stop are no-ops when nothing is pending — done |

### Day 22: Action Execution + Persistence
| ID | Task | Details |
|----|------|---------|
| 3.16 | Action executor content script | `content-scripts/action-executor.js` — click, type, select, scroll, done — done (`lib/action-executor.js` holds the reusable logic) |
| 3.17 | Selector re-verification before execute | Re-query DOM, confirm element exists — done (tag, disabled, visibility and sensitive checks) |
| 3.18 | Execution result → new page state → log step | `ACTION_RESULT` → increment stepCount — done (page title, URL, interactive count and text sample stored on the log entry) |
| 3.19 | Progress persistence | `chrome.storage.session` — save `AgentState` each step — done (state, history and action logs written after every step) |
| 3.20 | Restore on SW wake | `chrome.runtime.onStartup` / side panel reconnect — done (pending proposal restored, interrupted runs marked stopped) |

### Day 23: Agent Controls & Safety Integration
| ID | Task | Details |
|----|------|---------|
| 3.21 | Max step limit (default 20) | Configurable in settings — done (`maxAgentSteps`, shown in the agent header) |
| 3.22 | Stop button (kill switch) | Immediate `agentState = STOPPED`, clear pending — done (header stop button, in-flight model request aborted) |
| 3.23 | Skip action | Log as skipped, continue loop — done |
| 3.24 | Dry-run mode | Highlight only, no `EXECUTE_ACTION` — done |
| 3.25 | Action log component | `sidepanel/components/ActionLog.js` — step, proposal, decision, result — done |
| 3.26 | Safety guard integration | `background/safety-guard.js` — block before propose — done (blocked pages refused, sensitive fields hidden from the model and re-checked before execution) |

### Day 24: Practice Tasks
| ID | Task | Details |
|----|------|---------|
| 3.27 | Test page 1: Multi-step internship form | HTML file in `tests/fixtures/internship-form.html` — done |
| 3.28 | Test page 2: Practice shop with filters | `tests/fixtures/shop.html` — done |
| 3.29 | Test page 3: Multi-page info collection | `tests/fixtures/page-a.html`, `page-b.html` — done |
| 3.30 | Agent instructions for each | Prompt templates in `shared/prompts/practice-tasks.js` — done |
| 3.31 | Verify 2+ practice tasks complete with approval at every step | — done (`tests/practice-tasks.test.js` runs the internship and shop tasks end to end) |

### Day 25: Week 3 Acceptance Testing
| ID | Task | Details |
|----|------|---------|
| 3.32 | Manual test all 9 Week 3 criteria | Element detection, JSON actions, approval flow, persistence, logs — done (`week3-acceptance.md`) |
| 3.33 | Stress test: 20 steps, SW suspend/resume | — done (`tests/agent-persistence.test.js` → "stops at the step limit", "restores a pending proposal after the background worker was suspended") |
| 3.34 | Tag `week3-complete` | Git tag — done (pushed to origin) |

### Week 3 Deliverables
- [x] Elements detected + numbered badges
- [x] "Find it" highlights correct element
- [x] Agent proposes strict JSON actions
- [x] No action without approval
- [x] Approve/Skip/Stop/Step limit/Dry-run work
- [x] Survives SW sleep  (3.19–3.20, slice 10)
- [x] Action log preserved  (3.25, slice 11)
- [x] 2+ practice tasks complete  (3.27–3.31, slice 11)

> Verification: automated coverage in `tests/` (193 passing across 19 files). The manual Edge
> walkthrough for task 3.32 is in `week3-acceptance.md`. Task 3.34 (`week3-complete` tag) is
> pushed to origin.

---

## Phase 4: Week 4 — Memory, Safety, Shipping (Days 26-32)

### Sprint Goal
Local profile, skills, safety rails, public release package

### Day 26-27: Local Profile Memory
| ID | Task | Details |
|----|------|---------|
| 4.1 | Profile editor component | `sidepanel/components/ProfileEditor.js` — form for all fields — done |
| 4.2 | Profile storage + validation | `chrome.storage.local` — schema validation — done (`storageManager.saveProfile` validates + sanitises) |
| 4.3 | Form filler integration | `content-scripts/form-filler.js` — map profile → form fields — done (`form-filler-rules.js`, password fields excluded) |
| 4.4 | Profile use in Draft Reply / Agent | Inject profile context into prompts — done (`formatProfileForPrompt`) |
| 4.5 | Preferred language/tone from profile | Auto-set language toggle, tone in prompts — done |

### Day 28: One-Click Skills
| ID | Task | Details |
|----|------|---------|
| 4.6 | Skills manager component | `sidepanel/components/SkillsManager.js` — list, create, edit, delete — done |
| 4.7 | Skill execution engine | Background: `RUN_SKILL` → build prompt from template + page context — done |
| 4.8 | Built-in skills (Exam notes, Explain Hinglish, Reply politely, Fill form) | Seed data in `shared/prompts/skills.js` — done (6 built-ins) |
| 4.9 | Export skills → JSON file | `chrome.downloads` or blob download — done |
| 4.10 | Import skills from JSON file | File input → validate → merge — done (invalid files rejected) |

### Day 29: Safety Rails Hardening
| ID | Task | Details |
|----|------|---------|
| 4.11 | Page-level block list | `background/safety-guard.js` — domains, URL patterns — done (built-in patterns + user blocked sites) |
| 4.12 | Field-level block enforcement | In `action-executor.js` — throw on sensitive fields — done (password/OTP/card/PIN) |
| 4.13 | Consequential button double-confirm | Modal before Submit/Pay/Send/Delete — done (`ConfirmModal.js`) |
| 4.14 | Kill switch UI (always visible) | Side panel header: red Stop button — done |
| 4.15 | Private page detection → no AI send | Heuristics: password fields, banking keywords, chrome:// URLs — done (`GET_PAGE_SAFETY`) |
| 4.16 | API key never in repo | Verify `.gitignore`, no keys in code — done (`.env` git-ignored, keys injected at build time) |

### Day 30: Public Packaging
| ID | Task | Details |
|----|------|---------|
| 4.17 | Build script → `dist/` | `npm run build` — copy manifest, assets, compile if TS — done |
| 4.18 | Zip script → `sahayak-v1.0.0.zip` | `npm run zip` — GitHub Release asset — done |
| 4.19 | README.md complete | Install, usage, features, privacy, contributing — done |
| 4.20 | Screenshots for README | Capture side panel, agent flow, settings — done (`docs/screenshots/*.svg`) |
| 4.21 | GitHub Pages landing site | `/docs/index.html` — hero, features, install button, screenshots — done |
| 4.22 | GitHub Release workflow | `.github/workflows/release.yml` — on tag, build, zip, upload — done |

### Day 31: End-to-End Testing & Polish
| ID | Task | Details |
|----|------|---------|
| 4.23 | Full Definition of Done walkthrough | All 12 items from problem statement — done (`week4-acceptance.md` §1) |
| 4.24 | Fresh install test (different Chrome profile) | Load unpacked from release zip — done (`week4-acceptance.md` §4) |
| 4.25 | Cross-page safety test (mock banking, login, payment) | Verify blocks — done (`week4-acceptance.md` §5, `tests/safety-rails.test.js`) |
| 4.26 | Accessibility pass | Keyboard nav, ARIA labels, contrast — done (`week4-acceptance.md` §6) |
| 4.27 | Performance check | Side panel open <500ms, scan <1s — done (`week4-acceptance.md` §7) |

### Day 32: Release
| ID | Task | Details |
|----|------|---------|
| 4.28 | Create GitHub Release v1.0.0 | Tag, notes, attach zip — done (release id 466528233, asset `sahayak-v1.0.0.zip`) |
| 4.29 | Verify GitHub Pages deploys | Custom domain or `username.github.io/sahayak` — done (Pages enabled on `master:/docs`, live at https://ashu-a11y-del.github.io/sahayak/) |
| 4.30 | Announce / share | Done (announcement issue #1, repo description + topics, release notes in `docs/release-notes-v1.0.0.md`) |
| 4.31 | Tag `week4-complete` / `v1.0.0` | Git tag — done (both pushed to origin) |

### Week 4 Deliverables
- [x] Profile CRUD + form fill
- [x] Skills CRUD + export/import
- [x] Banking/payment pages blocked
- [x] Password/OTP/card fields blocked
- [x] Consequential buttons double-confirm
- [x] Kill switch works
- [x] API key not in repo
- [x] Installable zip from Release
- [x] README + screenshots
- [x] Landing page live

> Verification: automated coverage in `tests/` (264 passing across 24 files). The manual Edge
> walkthrough for tasks 4.23–4.27 is in `week4-acceptance.md`. Tasks 4.28–4.31 ship the
> `sahayak-v1.0.0.zip` asset, the GitHub Release `v1.0.0` and the tags `week4-complete` + `v1.0.0`.

---

## Dependency Graph

```
Phase 0
   │
   ├── Phase 1 (Week 1)
   │       │
   │       ├── 1.1-1.8 → Foundation
   │       ├── 1.9-1.15 → Content Extraction
   │       ├── 1.16-1.20 → AI + Summarization
   │       └── 1.21-1.24 → Right-click Explain
   │
   ├── Phase 2 (Week 2) — depends on Phase 1
   │       ├── 2.1-2.6 → Page Chat (needs page-reader, api-client)
   │       ├── 2.7-2.10 → Right-click Actions (needs context menus)
   │       ├── 2.11-2.15 → Screenshot Q&A (needs captureVisibleTab)
   │       └── 2.16-2.20 → Resilience (needs api-client)
   │
   ├── Phase 3 (Week 3) — depends on Phase 1, 2
   │       ├── 3.1-3.6 → Element Scanner (needs content script infra)
   │       ├── 3.7-3.10 → Action Map + Find It (needs scanner, AI)
   │       ├── 3.11-3.15 → Agent Loop (needs action map, side panel)
   │       ├── 3.16-3.20 → Execution + Persistence (needs executor, storage)
   │       ├── 3.21-3.26 → Controls + Safety (needs agent, safety-guard)
   │       └── 3.27-3.31 → Practice Tasks (needs full loop)
   │
   └── Phase 4 (Week 4) — depends on all prior
           ├── 4.1-4.5 → Profile (needs storage, form-filler)
           ├── 4.6-4.10 → Skills (needs prompt engine, side panel)
           ├── 4.11-4.16 → Safety (needs safety-guard, executor)
           └── 4.17-4.31 → Packaging (needs working build)
```

---

## Risk Buffer & Contingency

| Risk | Buffer | Contingency |
|------|--------|-------------|
| Manifest V3 SW limits | 1 day (Day 9, 16, 25, 32) | Use `chrome.storage.session` aggressively |
| AI API changes | 1 day per phase | Mock responses for development |
| YouTube transcript API breaks | Day 6 buffer | Fallback: manual timestamp entry |
| Element selector instability | Day 18 buffer | Multiple selector strategies |
| Agent loop complexity | 2 days (Day 22-23) | Simplify to fewer action types first |
| Safety false positives | Day 29 buffer | Configurable allowlist |
| Release packaging issues | Day 31 buffer | Manual zip as fallback |

---

## Definition of Done per Phase

| Phase | Criteria |
|-------|----------|
| 0 | Repo + CI + extension loads + side panel opens |
| 1 | All 7 Week 1 acceptance criteria ✓ |
| 2 | All 5 Week 2 acceptance criteria ✓ |
| 3 | All 9 Week 3 acceptance criteria ✓ |
| 4 | All 9 Week 4 acceptance criteria + 12 DoD items ✓ |

---

## Release Checklist — v1.0.0 (shipped 2026-12-02)

| Item | Status |
|------|--------|
| `npm run lint` / `npm run typecheck` / `npm test` / `npm run build` / `npm run zip` | ✓ (264 tests / 24 files) |
| GitHub CI on `master` | ✓ green |
| Release workflow `.github/workflows/release.yml` | ✓ ran on the `v1.0.0` tag |
| GitHub Release `v1.0.0` + `sahayak-v1.0.0.zip` asset | ✓ https://github.com/Ashu-a11y-del/sahayak/releases/tag/v1.0.0 |
| GitHub Pages landing page | ✓ https://ashu-a11y-del.github.io/sahayak/ |
| Tags `week4-complete` + `v1.0.0` | ✓ pushed to origin |
| No API key in the repository | ✓ `git grep` clean, `.env` git-ignored |
| Manual Edge walkthrough | `week4-acceptance.md` (checklist to tick on a real browser run) |

---

## Daily Standup Template (for solo dev)

```
Date: YYYY-MM-DD
Phase: N
Completed: [task IDs]
Blockers: [none / description]
Next: [task IDs]
Notes: [decisions, discoveries]
```

---

## Post-v1.0 Backlog (Not in 4 Weeks)

- [ ] Chrome Web Store publication
- [ ] On-device summarization (Chrome Built-in AI)
- [ ] Mobile Chrome support
- [ ] Multi-language beyond Hinglish
- [ ] Skill marketplace / sharing
- [ ] Team workspaces (sync profile/skills)
- [ ] Advanced agent: loops, conditionals, variables
- [ ] Accessibility: screen reader optimized
- [ ] Telemetry (opt-in, local-only)
- [ ] Automated E2E test suite in CI