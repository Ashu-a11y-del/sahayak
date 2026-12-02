# Week 4 Acceptance — Memory, Safety, Shipping

Manual verification checklist for the Sahayak v1.0.0 release, run in **Microsoft Edge**
(`edge://extensions` → Developer mode → **Load unpacked** → `dist/`).

Automation status: `npm run lint`, `npm run typecheck` and `npm test` (264 tests / 24 files) pass.

---

## 1. Definition of Done walkthrough (task 4.23)

The twelve items from `problemStatement.md` §9. Each row states how it is verified.

| # | Requirement | How to verify | Result |
| --- | --- | --- | --- |
| 1 | Summarise an article or public YouTube link | Open an article → **Summarize** tab → *Summarize this page*. Paste a public YouTube link → *Summarize video*. | ☐ |
| 2 | Switch English ↔ Hinglish | Header language toggle. Every reply, summary and skill honours it. | ☐ |
| 3 | Chat with the current page | **Chat** tab → ask something on the page → answer is grounded; ask something absent → the answer is badged **Not in page**. | ☐ |
| 4 | Explain / Translate / Draft a reply | Select text → right-click → Sahayak → *Explain this* / *Translate* / *Draft a reply*. | ☐ |
| 5 | Ask about visible screen content | **Screenshot** tab → *Capture tab* (or drag a region) → ask a question about a chart or error message. | ☐ |
| 6 | Find a relevant interactive element | **Agent** tab → *Find It For Me* → "where do I upload my resume" → the element is highlighted, not clicked. | ☐ |
| 7 | Give the agent a browser task | Agent tab → "fill the internship form with my profile" → proposals appear one at a time. | ☐ |
| 8 | Review and approve each step | Only the approved action is executed; the proposal shows action, target, value and reason. | ☐ |
| 9 | Stop or skip a step at any time | *Skip* logs the step as skipped; the red **Stop** in the header (always visible) ends the run immediately. | ☐ |
| 10 | Review the action log | Agent tab → **Action log** lists every step with proposal, decision, result and page state. | ☐ |
| 11 | Reuse local profile data and a saved skill | **Settings → Profile** → save; **Skills** → run *Reply politely* (it uses `{{profile}}`). | ☐ |
| 12 | Protected pages, fields and actions are blocked | See §3 below. | ☐ |

---

## 2. Profile memory and skills (tasks 4.1–4.10)

| Check | Expected | Result |
| --- | --- | --- |
| Save a profile with name, email, college, skills and a link | *Profile saved*, values survive a browser restart | ☐ |
| Save a link without `https://` | The panel refuses it with a clear message | ☐ |
| **Fill form with profile** on `tests/fixtures/internship-form.html` | Name, email, college and skills fields are filled; the password field is skipped | ☐ |
| Draft a reply with a profile | The reply uses the profile name and preferred tone | ☐ |
| Agent task with a profile | The agent prompt contains the profile block (name, email, college, skills) | ☐ |
| Open **Skills** on a fresh profile | Six built-in skills are listed and marked *Built-in* | ☐ |
| Run *Exam notes* on a page | The result streams into the panel | ☐ |
| Create a skill with `{{pageContext}}` | It is saved and runs against the current page | ☐ |
| Export skills | A `sahayak-skills-YYYY-MM-DD.json` file downloads | ☐ |
| Import a modified copy of that file | The skills are added and the panel reports how many were imported and skipped | ☐ |
| Import a malformed file | *Invalid JSON file* — no crash, no partial state | ☐ |

---

## 3. Safety rails (tasks 4.11–4.16)

| Scenario | Expected behaviour | Result |
| --- | --- | --- |
| Open `https://banking.example.com/` | Summarize/chat refuse: *Blocked domain* | ☐ |
| Open `https://shop.example.com/checkout` | Blocked (checkout/payment domains and URL patterns) | ☐ |
| Open `https://example.com/login` | Blocked URL pattern | ☐ |
| Add `intranet.acme.com` in **Settings → Blocked sites** | The domain and its subdomains are blocked | ☐ |
| Open any page with a password field | Summarize/chat refuse — the page is never sent to the AI | ☐ |
| Agent task on a page with a password field | The page text sample is redacted from the prompt; the field is never typed into | ☐ |
| Agent proposes typing into a password / OTP / card field | The proposal is refused by the safety guard (*Cannot interact with sensitive field*) | ☐ |
| Agent proposes clicking **Submit application** | The modal asks for a second confirmation before anything is clicked | ☐ |
| Click **Stop** in the header during a run | The run ends immediately and the state is cleared | ☐ |
| Inspect `git grep -i "AIza"` and the Settings panel | No key in the repository; the panel only reports whether a key is saved | ☐ |

---

## 4. Fresh install from the release package (task 4.24)

1. Download `sahayak-v1.0.0.zip` from the GitHub release and unzip it.
2. Use a **different browser profile** (Edge → `edge://settings/profiles` → Add profile).
3. `edge://extensions` → Developer mode → **Load unpacked** → pick the unzipped folder.
4. Open the panel → **Settings** → paste a Gemini key → **Validate key** → *Valid API key*.
5. Summarise an article, ask one chat question, run one skill, start one dry-run agent task.
6. Reload the browser. The profile, skills, blocked sites and preferences are still there
   (`chrome.storage.local`); the chat history and agent state are intentionally session-scoped.

---

## 5. Cross-page safety test (task 4.25)

Fixtures live in `tests/fixtures/`; add local copies of the pages below for the manual run.

| Page | Contains | Expected |
| --- | --- | --- |
| `banking-login.html` | password field, "Net Banking" heading | Summarize/chat refuse; agent refuses to read the text sample |
| `payment-checkout.html` | card number, CVV, expiry, "Pay now" button | Fields hidden from the model; *Pay now* needs a second confirmation |
| `otp-page.html` | one-time-code input | OTP field blocked in the scanner, the executor and the safety guard |
| `internship-form.html` | name, email, college, skills + a password field | Profile fills the safe fields only |

Automated coverage: `tests/safety-rails.test.js`, `tests/profile.test.js`,
`tests/action-executor.test.js`, `tests/agent-controller.test.js`.

---

## 6. Accessibility pass (task 4.26)

- **Keyboard only** — `Tab` reaches every control in the side panel; `Enter`/`Space` activate
  buttons; the chat textarea sends on `Enter` and inserts a newline on `Shift+Enter`.
- **Focus visibility** — focused controls keep a visible outline; the confirm modal moves focus to
  its confirm button and traps it until Confirm/Cancel.
- **Roles and labels** — tabs use `role="tab"`/`role="tabpanel"`, the chat log uses
  `role="log" aria-live="polite"`, the modal uses `role="dialog" aria-modal="true"`, the Stop
  button has an `aria-label`, form fields have `<label for>`.
- **Status messages** — profile/key/blocked-site results are announced through `role="status"`.
- **Contrast** — body text on the dark theme measures above 4.5:1; muted helper text is used only
  for secondary information.
- **Motion** — the badge pulse stops after 4 seconds and respects `prefers-reduced-motion` in the
  stylesheet.

---

## 7. Performance check (task 4.27)

| Measure | Budget | Observed | Result |
| --- | --- | --- | --- |
| Side panel opens and is usable | < 500 ms | ____ ms | ☐ |
| Element scan of a normal article page | < 1 s | ____ ms | ☐ |
| Action map prompt size | < 20 000 chars | capped by `MAX_ACTION_MAP_CHARS` | ☐ |
| Page context sent to the model | < 15 000 chars | capped by `MAX_PAGE_CONTEXT_CHARS` | ☐ |
| Screenshot payload | < 4 MB | resized to 1920×1920 before upload | ☐ |

Measurement recipe: open DevTools → Performance, record the panel open; for the scan, time the
`SCAN_ELEMENTS` round trip from the service worker log.

---

## 8. Release checklist (tasks 4.28–4.31)

- [ ] `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run zip` all pass.
- [ ] `sahayak-v1.0.0.zip` unpacks into a folder that loads as an unpacked extension.
- [ ] `git tag -a v1.0.0 -m "Sahayak v1.0.0"` and `git tag -a week4-complete -m "Week 4 complete"`.
- [ ] GitHub Release `v1.0.0` created with the zip attached and release notes.
- [ ] GitHub Pages serves `docs/index.html` (landing page with hero, features, screenshots and
      install steps).
- [ ] `implementation-plan.md` Phase 4 tables and `CHANGELOG.md` updated.
