# Week 2 Acceptance Checklist (tasks 2.21 – 2.23)

Week 2 of Sahayak ("The Brain: Understand the Page and the Screen") covers page chat,
right-click actions, screenshot Q&A and free-tier resilience.

## Automated coverage (`npm test`)

| ID | Criterion | Covered by |
|----|-----------|------------|
| A1 | Model fallback chain Flash-Lite → Flash → Groq | `tests/api-client.test.js` → "model fallback chain" |
| A2 | Image requests never fall through to the text-only provider | `tests/api-client.test.js` → "does not use the text-only groq fallback" |
| A3 | Rate limit (429) is retried with backoff, then reported | `tests/api-client.test.js` → "rate limit handling" |
| A4 | Quota exhaustion is distinguished from rate limiting and degrades gracefully | `tests/api-client.test.js` → "quota handling" |
| A5 | Requests time out after 30s and abort cleanly | `tests/api-client.test.js` → "timeout handling" |
| A6 | Rapid concurrent requests do not crash and recover via fallback | `tests/api-client.test.js` → "load behaviour" |
| A7 | Invalid JSON from the model is repaired by a second call | `tests/api-client.test.js` → "json validation retry" |
| A8 | Model output cannot inject HTML or `javascript:` links | `tests/markdown-renderer.test.js` |
| A9 | Credentials fall back to the built-in key on a fresh install | `tests/contracts.test.js` → "storage manager" |
| A10 | Message types and response schemas stay consistent | `tests/contracts.test.js` → "message type contract", "response schemas" |

## Manual checks to run in Microsoft Edge

Build first (`npm run build`), then load `dist/` via `edge://extensions` → *Developer mode* →
*Load unpacked*.

### 1. The user can chat with the current page
1. Open any article page (for example a news or docs page).
2. Open the Sahayak side panel → **Chat** tab.
3. Ask: *"What is this page about?"*
4. **Expected:** an answer that reflects the page, not generic filler.

### 2. Answers remain grounded in page content
1. On the same page, ask: *"What is the capital of France?"* (a fact that is **not** on the page).
2. **Expected:** the assistant says it cannot find that information on the current page.
3. If the response is invented, tighten the grounding prompt in
   `src/background/service-worker.js` → `handlePageChat`.

### 3. Right-click actions work
1. Select a paragraph of text on the page.
2. Right-click → **Sahayak** → **Explain**.
3. **Expected:** an explanation appears in the side panel.
4. Repeat with **Translate** and **Draft Reply**.
5. **Expected:** each produces output in the side panel; switching the language toggle to
   Hinglish changes the output language.

### 4. The user can ask a question about a visible screenshot
1. Open the **Screenshot** tab in the side panel.
2. Click **Capture Full Tab** → a preview appears.
3. Type a question (for example *"What is the main heading on this page?"*) → **Ask Question**.
4. **Expected:** an answer describing the visible content.
5. Click **Select Region** → drag a rectangle over part of the page → release.
6. **Expected:** only the selected region is captured and previewed.
7. Press **Escape** during selection → **Expected:** the overlay is removed and an error is shown.

### 5. Model errors and rate limits do not crash the extension
1. Temporarily set an invalid Gemini key in **Settings** → **Validate API Key**.
2. Send a chat message.
3. **Expected:** an inline error with a **Retry** button and a toast; the panel stays usable.
4. Simulate a rate limit by sending several requests quickly.
5. **Expected:** the header badge shows the active model, then *"Rate limited (Ns)"*, then
   *"Quota reached"* if quota is exhausted. The extension never shows a blank panel.

### 6. Extra sanity checks
- Reload the extension and confirm the side panel still opens with no errors in
  `edge://extensions` → *service worker* → **Inspect** → Console.
- Confirm `chrome.storage.local` contains the credentials after saving settings.
- Confirm no `Uncaught` errors appear when switching tabs rapidly.

## Task 2.22 — load test

`npm test` includes a load scenario: 25 concurrent requests plus 10 concurrent requests where
the primary model fails and the fallback succeeds. To exercise the real provider, run the
following from the Edge service-worker console while the side panel is open:

```js
await Promise.all(Array.from({ length: 20 }, (_, i) =>
  chrome.runtime.sendMessage({ type: 'PAGE_CHAT', question: 'Summarise in one line', tabId: <activeTabId> })
));
```

Watch the model badge in the header: it should move from **Flash-Lite** to **Flash** if the
free tier is throttled, and the panel must stay responsive.

## Task 2.23 — tag

```bash
git tag -a week2-complete -m "Week 2 complete: page chat, right-click actions, screenshot Q&A, resilience"
git push origin week2-complete
```

Requires the GitHub repository to exist first (`https://github.com/Ashu-a11y-del/sahayak`).
