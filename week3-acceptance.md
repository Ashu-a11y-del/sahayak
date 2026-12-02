# Week 3 Acceptance Checklist (tasks 3.32–3.34)

Covers the whole of Week 3: element scanning and "Find it" (3.1–3.10), the agent loop
(3.11–3.15), action execution and persistence (3.16–3.20), controls and safety
(3.21–3.26) and the practice tasks (3.27–3.33).

Build first (`npm run build`), then load `dist/` via `edge://extensions` →
*Developer mode* → *Load unpacked*.

For the practice pages, open `tests/fixtures/internship-form.html` and
`tests/fixtures/shop.html` as local files. If the badges do not appear on a `file://`
page, tick *Allow access to file URLs* on the extension details page.

## Automated coverage (`npm test`)

| ID | Criterion | Covered by |
|----|-----------|------------|
| A1 | Elements are classified by tag and ARIA role | `tests/element-classifier.test.js` → "classifyElement" |
| A2 | Password / OTP / card / PIN fields are flagged sensitive | `tests/element-classifier.test.js` → "detectSensitive" |
| A3 | The action map is formatted compactly for the model | `tests/agent-prompts.test.js` → "formatActionMapForPrompt" |
| A4 | The agent prompt contains task, step, elements, history and profile | `tests/agent-prompts.test.js` → "buildAgentPrompt" |
| A5 | Proposals require `targetId` for click/type/select/scroll and `value` for type/select | `tests/agent-schema.test.js` → "ActionProposalSchema" |
| A6 | A proposed target must exist in the current action map | `tests/agent-schema.test.js` → "validateTargetExists" |
| A7 | Sensitive fields and submit buttons are handled by the safety guard | `tests/agent-schema.test.js` → "safetyGuard.validateActionProposal" |
| A8 | Sensitive fields are hidden from the model before it proposes | `tests/agent-schema.test.js` → "safetyGuard.createSafeActionMap", `tests/agent-persistence.test.js` → "hides sensitive fields from the model prompt" |
| A9 | No action runs without an explicit approve/skip/stop decision | `tests/agent-controller.test.js` → "never executes an action without an explicit decision" |
| A10 | Skip advances the step without executing | `tests/agent-controller.test.js` → "skips a step without executing it", `tests/agent-persistence.test.js` → "records skipped steps without running them" |
| A11 | Stop halts the loop immediately | `tests/agent-controller.test.js` → "stops immediately" |
| A12 | Dry run highlights instead of acting | `tests/agent-controller.test.js` → "highlights instead of executing in dry run mode" |
| A13 | "Find it" highlights the matched element | `tests/find-element.test.js` → "find element flow" |
| A14 | "Find it" refuses unknown ids and sensitive fields | `tests/find-element.test.js` → "find element flow" |
| A15 | The executor re-checks the element before it acts | `tests/action-executor.test.js` → "verifyTarget" |
| A16 | Click, type, select and scroll are executed with the right events | `tests/action-executor.test.js` → "applyAction" |
| A17 | Sensitive fields are refused at execution time too | `tests/action-executor.test.js` → "refuses to type into a sensitive field" |
| A18 | Each step records the new page state | `tests/action-executor.test.js` → "capturePageState", `tests/agent-persistence.test.js` → "saves the state and the history after every step" |
| A19 | The run survives a suspended background worker | `tests/agent-persistence.test.js` → "restores a pending proposal after the background worker was suspended" |
| A20 | An interrupted run is restored as stopped | `tests/agent-persistence.test.js` → "marks an interrupted run as stopped" |
| A21 | The step limit comes from the settings and stops the loop | `tests/agent-persistence.test.js` → "takes the step limit from the saved preferences", "stops at the step limit" |
| A22 | Blocked pages are refused before the agent starts | `tests/agent-persistence.test.js` → "refuses to start on a blocked page" |
| A23 | A proposal that targets a sensitive field is blocked | `tests/agent-persistence.test.js` → "blocks a proposal that targets a sensitive field" |
| A24 | Two practice tasks complete with approval at every step | `tests/practice-tasks.test.js` → "practice tasks run with approval at every step" |
| A25 | The practice task catalogue and its prompts are complete | `tests/practice-tasks.test.js` → "practice task catalogue" |

## Manual checks to run in Microsoft Edge

### 1. Elements are detected and numbered
1. Open `tests/fixtures/internship-form.html`.
2. Open the Sahayak side panel → **Agent** tab.
3. Enter a task such as `Fill the internship application form` → **Start Task**.
4. **Expected:** numbered badges appear over the interactive elements on the page.

### 2. "Find it for me" highlights the right element
1. In the **Find It For Me** box, type `the submit button`.
2. **Expected:** the panel shows the matched element id and label, and the page scrolls to
   that element and pulses its badge red.
3. Try `the password field`.
   **Expected:** the panel reports that the element is restricted and nothing is highlighted.

### 3. Nothing happens without approval
1. Start a task that proposes a click.
2. **Expected:** the proposal appears in the panel with the target element and a reason.
   The page does **not** change yet.
3. Press **Skip** → **Expected:** the step is logged as skipped and the page is untouched.
4. Press **Approve** → **Expected:** the action runs and the log records the result.
5. Press **Stop** mid-run → **Expected:** the agent halts and the panel shows "Task Stopped".

### 4. Dry run
1. Enable the **Dry Run** toggle.
2. Approve a proposed action.
3. **Expected:** the element is highlighted but the page is not modified, and the log says
   `Dry run - highlighted only`.

### 5. Safety rails
1. Point the agent at a page with a password field and ask it to log in.
2. **Expected:** the agent refuses and the panel shows an error; no value is typed.
3. Ask it to press a **Submit** button.
   **Expected:** the proposal is marked *Requires confirmation*.
4. Ask the agent to work on `https://mybank.example.com/login`.
   **Expected:** the run is refused before any proposal is made.

### 6. Execution, logging and persistence
1. Approve a `type` action on the internship form.
   **Expected:** the field is filled, the page picks up the change and the log entry shows
   `Succeeded` plus the page title and the number of interactive elements.
2. Close the side panel, wait a minute (so the browser can suspend the background worker),
   then open it again.
   **Expected:** the running state is restored, the pending proposal is shown again and the
   log still lists every earlier step.
3. Approve the restored proposal.
   **Expected:** the action runs exactly once and the loop continues from the same step.

### 7. Step limit
1. In **Settings** set **Max Agent Steps** to `5`.
2. Start a task that keeps proposing clicks.
3. **Expected:** after five steps the agent stops with "Maximum step limit reached" and
   the panel shows the step count against the limit.

### 8. Practice tasks
1. Open `tests/fixtures/internship-form.html` and run
   `Fill the internship application form with my profile details, then stop at the review step and wait for me.`
2. **Expected:** every step is proposed first and only runs after **Approve**; the form is
   filled but **Submit application** is not pressed.
3. Open `tests/fixtures/shop.html` and run
   `Filter this shop to accessories under 50, sort by price low to high, then add the cheapest matching product to the cart. Do not check out.`
4. **Expected:** the filters change one at a time, one product is added and **Checkout** is
   never pressed.

### 9. Extra sanity checks
- Confirm the action log shows each step, its decision and its result.
- Confirm no `Uncaught` errors appear in the service-worker console.
- Confirm the badges disappear when the agent is stopped.
