# Week 1 Acceptance Checklist (tasks 1.27 – 1.28)

Week 1 of Sahayak ("The Eyes: Read the Web") covers the extension shell, settings, article and
YouTube summarization, the language toggle and the right-click "Explain" action.

## Automated coverage (`npm test`)

| ID | Criterion | Covered by |
|----|-----------|------------|
| A1 | The extension loads and the side panel opens with all tabs | manual only (see below) |
| A2 | The API key is stored in `chrome.storage.local`, never hardcoded | `tests/contracts.test.js` → "storage manager" |
| A3 | Summary responses are validated against a strict schema | `tests/contracts.test.js` → "response schemas" |
| A4 | Article and YouTube prompts request TL;DR, 5 key points and next steps | `tests/summarization-prompts.test.js` |
| A5 | The language toggle changes the instruction sent to the model | `tests/summarization-prompts.test.js`, `tests/system-prompts.test.js` |
| A6 | Right-click prompts are built from the selection text only | `tests/system-prompts.test.js` |
| A7 | Model output cannot inject HTML or `javascript:` links | `tests/markdown-renderer.test.js` |
| A8 | YouTube video ids are parsed from every supported URL shape | `tests/timestamp-parser.test.js` |
| A9 | Chapter timestamps round-trip into clickable links | `tests/timestamp-parser.test.js` |
| A10 | API errors are turned into user-friendly messages | `tests/error-handler.test.js` |

## Manual checks to run in Microsoft Edge

Build first (`npm run build`), then load `dist/` via `edge://extensions` → *Developer mode* →
*Load unpacked*.

### 1. The extension loads in the browser
1. Open `edge://extensions`.
2. Confirm **Sahayak** is listed with no errors and version `1.0.0`.
3. Click the Sahayak toolbar icon.
4. **Expected:** the side panel opens with the Summarize, Chat, Screenshot, Agent, Skills and
   Settings tabs.

### 2. The side panel opens with tabs
1. Click through every tab.
2. **Expected:** each tab renders its own view with no console errors
   (`edge://extensions` → *service worker* → **Inspect** → Console).
3. Press `Ctrl+Shift+S` anywhere on a page.
4. **Expected:** the side panel opens.

### 3. The API key is saved in settings
1. Open the **Settings** tab.
2. Paste a Gemini API key, click **Validate API Key**.
3. **Expected:** the status line turns green with "Valid API key"; a bad key turns red.
4. Click **Save All Settings**.
5. **Expected:** a "Settings saved" toast appears and the key is stored in `chrome.storage.local`
   (check via the service-worker inspector).
6. Confirm no key is present in the repository (`git grep coa_` returns only the documented fallback).

### 4. Right-click "Explain" works
1. Select a paragraph on any page.
2. Right-click → **Explain with Sahayak**.
3. **Expected:** the side panel opens and the explanation streams into the Chat tab.
4. Repeat with a technical paragraph.
5. **Expected:** the answer is broken into readable points.

### 5. An article becomes a structured summary
1. Open a long article page.
2. Side panel → **Summarize** tab → **Summarize Current Page**.
3. **Expected:** a card with a TL;DR line, exactly 5 key points, and a "What to Do Next" list.

### 6. A YouTube link becomes a summary with clickable timestamps
1. Paste a YouTube URL into the Summarize tab and click **Summarize**.
2. **Expected:** the same TL;DR / key points / next steps card, plus a **Chapters** list.
3. Click a chapter.
4. **Expected:** the video opens at that timestamp.
5. If the transcript is unavailable, a clear "No transcript available for this video" error appears
   instead of a crash.

### 7. The English / Hinglish toggle works
1. Switch the header toggle to **Hinglish**.
2. Summarize the same article again.
3. **Expected:** the summary is written in Hinglish (Hindi in English script).
4. Reload the side panel.
5. **Expected:** the toggle is still on Hinglish (the preference is persisted).

## Task 1.28 — tag

```bash
git tag -a week1-complete -m "Week 1 complete: extension shell, settings, summaries, language toggle, right-click explain"
git push origin week1-complete
```

Requires the GitHub repository to exist first (`https://github.com/Ashu-a11y-del/sahayak`).
