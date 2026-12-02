# Week 3 Acceptance Checklist (tasks 3.32–3.34)

Covers the parts of Week 3 implemented so far (slices 7–9, tasks 3.1–3.15).
Tasks 3.16–3.31 are not yet built, so the execution and persistence sections
below are marked as pending.

Build first (`npm run build`), then load `dist/` via `edge://extensions` →
*Developer mode* → *Load unpacked*.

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
| A8 | No action runs without an explicit approve/skip/stop decision | `tests/agent-controller.test.js` → "never executes an action without an explicit decision" |
| A9 | Skip advances the step without executing | `tests/agent-controller.test.js` → "skips a step without executing it" |
| A10 | Stop halts the loop immediately | `tests/agent-controller.test.js` → "stops immediately" |
| A11 | Dry run highlights instead of acting | `tests/agent-controller.test.js` → "highlights instead of executing in dry run mode" |
| A12 | "Find it" highlights the matched element | `tests/find-element.test.js` → "find element flow" |
| A13 | "Find it" refuses unknown ids and sensitive fields | `tests/find-element.test.js` → "find element flow" |

## Manual checks to run in Microsoft Edge

### 1. Elements are detected and numbered
1. Open a page with a form, links and buttons (for example a job application).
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
3. **Expected:** the element is highlighted but the page is not modified.

### 5. Safety rails
1. Point the agent at a page with a password field and ask it to log in.
2. **Expected:** the agent refuses and the panel shows an error; no value is typed.
3. Ask it to press a **Submit** button.
   **Expected:** the proposal is marked *Requires confirmation*.

### 6. Extra sanity checks
- Reload the extension mid-task and confirm the side panel restores the running state.
- Confirm the action log shows each step, its decision and its result.
- Confirm no `Uncaught` errors appear in the service-worker console.
