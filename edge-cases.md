# Sahayak Edge Cases & Corner Scenarios

## 1. Extension Lifecycle Edge Cases

### 1.1 Service Worker Suspension/Termination
| Scenario | Impact | Handling |
|----------|--------|----------|
| SW sleeps during agent loop | Agent state lost, user sees broken flow | Persist `AgentState` to `chrome.storage.session` after every step; restore on `chrome.runtime.onStartup` and side panel reconnect |
| SW killed during API call | Request hangs, no response | Use `AbortController` with 30s timeout; on restart, check for incomplete step in storage, offer resume |
| SW restarts mid-streaming response | Partial response in UI | Stream chunks stored in session storage; on reconnect, replay or show "connection lost" |
| Multiple SW instances (race) | Duplicate processing | Use `chrome.storage.session` lock flag `agentLock: true`; acquire before starting task |

### 1.2 Side Panel Lifecycle
| Scenario | Impact | Handling |
|----------|--------|----------|
| User closes side panel during agent task | Task continues in background, no UI | Task persists in background; reopening panel reconnects to existing `agentState` |
| Side panel opened on `chrome://` / `edge://` / `about:` pages | APIs unavailable | Detect restricted URLs; show "Not supported on this page" with disabled controls |
| Side panel opened in incognito | Storage isolated, different SW | Check `chrome.runtime.getManifest().incognito`; separate state per context |
| Multiple tabs, one side panel | Context confusion | Side panel always reflects **active tab**; on tab switch, request fresh page context |

### 1.3 Extension Update/Reload
| Scenario | Impact | Handling |
|----------|--------|----------|
| Extension updated while agent running | State mismatch | Version check in storage; on mismatch, reset agent state, notify user |
| User disables/re-enables extension | All state cleared | Treat as fresh install; no persistence across disable |
| Manifest V3 version bump | Permissions change | Handle `chrome.runtime.onInstalled` with `reason: 'update'`; migrate storage schema |

---

## 2. Content Script Edge Cases

### 2.1 Injection & Communication
| Scenario | Impact | Handling |
|----------|--------|----------|
| Content script fails to inject (CSP, extension disabled) | No page reading, no agent | Catch `chrome.scripting.executeScript` errors; show "Cannot access this page" in side panel |
| Content script injected multiple times | Duplicate listeners, memory leak | Use `document.hasAttribute('data-sahayak-injected')` guard |
| Frame vs top-level document | Wrong context scanned | `all_frames: false` in manifest; ignore `window !== window.top` |
| Page navigates during scan | Stale ActionMap | Listen `chrome.tabs.onUpdated` → clear badges, invalidate `currentActionMap` |
| SPA navigation (no full reload) | Elements not rescanned | Listen `history.pushState`/`popstate` via wrapper; debounce rescan 500ms |

### 2.2 DOM & Element Detection
| Scenario | Impact | Handling |
|----------|--------|----------|
| Shadow DOM elements | Invisible to scanner | Use `element.shadowRoot` traversal; `ElementInternals` for form elements |
| Dynamically loaded elements (lazy) | Missed in initial scan | Observe `MutationObserver` on `document.body`; debounced rescan |
| Elements removed after scan | Badge orphans, invalid targetId | Before execute, re-verify selector exists; if not, return `ELEMENT_NOT_FOUND` |
| Overlapping/z-index badges | Badges hidden behind content | Use `position: fixed`, high `z-index: 2147483647`, `pointer-events: none` |
| Extremely long pages (10k+ elements) | Performance freeze | Limit scan to viewport + 2 screens; virtualize badge rendering |
| `contenteditable` divs, custom components | Not detected as inputs | Add `[contenteditable="true"]`, `[role="textbox"]` to selectors |
| File inputs, hidden inputs | Should not be actionable | Filter `type="file"`, `type="hidden"`, `disabled`, `readonly` |

### 2.3 Selector Stability
| Scenario | Impact | Handling |
|----------|--------|----------|
| No unique CSS selector (duplicate classes) | Re-targeting fails | Generate selector: `tag:nth-of-type(n)` + parent chain; fallback: XPath |
| Dynamic IDs/classes (React, Vue) | Selector breaks on re-render | Prefer semantic: `aria-label`, `name`, `placeholder`, `data-testid` |
| Element moves in DOM | Selector still valid but wrong position | Store `rect` at scan time; on execute, verify `rect` overlaps current position |

---

## 3. AI / API Edge Cases

### 3.1 Response Handling
| Scenario | Impact | Handling |
|----------|--------|----------|
| AI returns invalid JSON | Parse crash, agent stuck | Wrap `JSON.parse` in try/catch; request regeneration (max 2x); fallback to structured text parsing |
| AI returns valid JSON but wrong schema | Action execution fails | Validate against Zod/JSON Schema before use; on failure, log raw, retry with stricter prompt |
| AI hallucinates element ID (not in ActionMap) | Invalid target | Cross-reference `targetId` against current `ActionMap`; reject if missing |
| AI returns `action: "done"` prematurely | Task incomplete | Check if task instruction satisfied (keyword match); if not, re-prompt with "Continue" |
| Streaming response cut off | Incomplete answer | Accumulate chunks; on `done`, validate complete; if truncated, retry non-streaming |

### 3.2 Model-Specific
| Scenario | Impact | Handling |
|----------|--------|----------|
| Gemini Flash-Lite returns low quality | Poor summaries/actions | Detect short/low-confidence responses; auto-escalate to Flash |
| Groq fallback returns different format | Parsing fails | Normalize all model outputs to internal schema in `api-client.js` |
| Multimodal (Flash) rejects image >4MB | Screenshot Q&A fails | Compress client-side: max 1920px, quality 0.8, WebP |
| YouTube transcript unavailable (private, no CC) | Summarization fails | Detect early; show "Transcript not available for this video" |
| API key invalid/expired | All AI features broken | Validate on save + periodic; show banner "API key invalid — update in Settings" |

### 3.3 Rate Limits & Quotas
| Scenario | Impact | Handling |
|----------|--------|----------|
| Burst requests (user spams) | 429 errors | Client-side debounce: 500ms between user-initiated requests |
| Daily quota exhausted | All models fail | Show "Daily limit reached. Try tomorrow or add another API key" |
| `Retry-After` header missing | Backoff guesswork | Exponential: 1s, 2s, 4s, 8s (max 30s); jitter ±200ms |
| Concurrent requests from multiple tabs | Shared quota drain | Queue requests in background; process sequentially per model |

---

## 4. Agent Loop Edge Cases

### 4.1 State Machine
| Scenario | Impact | Handling |
|----------|--------|----------|
| User clicks Approve but SW slept | Decision lost | Store `pendingApproval` in session storage; on wake, re-present to user |
| User clicks Stop during execution | Partial action | `action-executor` checks `agentState === 'stopped'` before each DOM mutation |
| Max steps reached mid-task | Task incomplete | Auto-pause; show "Step limit reached. Increase in Settings or click Continue" |
| Page navigates during `AWAITING_APPROVAL` | ActionMap stale | On navigation, cancel pending approval, reset to `IDLE`, notify "Page changed — task paused" |
| Dry-run → user approves → execute | Race condition | Dry-run only highlights; approval triggers fresh scan before execute |

### 4.2 Action Execution
| Scenario | Impact | Handling |
|----------|--------|----------|
| Click triggers navigation | New page, old ActionMap | After `click`, wait `domContentLoaded` + 500ms; then auto-rescan |
| Type into input triggers validation/error | Form shows error | Capture post-execution screenshot/text; include in next reasoning step |
| Select dropdown triggers AJAX | Options load async | After `select`, wait for `networkIdle` or timeout 3s |
| Scroll target inside scroll container | `scrollIntoView` fails | Detect nearest scrollable ancestor; scroll that |
| Element covered by overlay/modal | Click hits wrong element | Check `elementFromPoint(rect.center)` matches target; if not, scroll/close overlay first |

### 4.3 "Find It For Me"
| Scenario | Impact | Handling |
|----------|--------|----------|
| No matching element | User frustrated | Return `{targetId: null, reason: "No matching element found"}`; suggest rephrase |
| Multiple matches | Ambiguity | Return top match + "Did you mean #3 or #7?" |
| Element is sensitive (password field) | Safety violation | Filter sensitive elements from ActionMap before sending to AI |

---

## 5. Safety & Privacy Edge Cases

### 5.1 Page-Level Blocking
| Scenario | Impact | Handling |
|----------|--------|----------|
| False positive: dev site has "payment" in URL | Legitimate page blocked | Allowlist via user setting; show "Blocked: [domain] — Allow?" toast |
| Subdomain of blocked domain (api.bank.com) | Over-blocking | Match full domain + path patterns; not just substring |
| User navigates to blocked page mid-agent | Agent on dangerous page | Detect on navigation; auto-stop agent, show warning |
| `chrome://extensions`, `chrome://settings` | Internal pages | Block by scheme `chrome://`, `edge://`, `brave://`, `about:` |

### 5.2 Field-Level Blocking
| Scenario | Impact | Handling |
|----------|--------|----------|
| Password field without `type="password"` (custom) | Missed protection | Check `autocomplete="current-password"`, `name*="pass"`, `aria-label*="password"` |
| OTP field disguised as text | Missed protection | Check `autocomplete="one-time-code"`, `inputmode="numeric"`, `maxlength="6"` |
| Credit card split across 4 inputs | Partial entry | Detect `[autocomplete^="cc-"]` group; block all if any matched |
| `contenteditable` used for password | Missed protection | Heuristic: if `contenteditable` + nearby label "password" → block |

### 5.3 Consequential Actions
| Scenario | Impact | Handling |
|----------|--------|----------|
| Button text "Submit" but actually "Save Draft" | False double-confirm | Check `form[action*="payment"]`, `form[action*="checkout"]`, button `type="submit"` in payment form |
| User disables double-confirm in settings | Risk | Never allow disabling for payment/OTP; only for generic "Submit" |
| Kill switch clicked during network request | Request in flight | `AbortController` on all pending fetches; `agentState = 'stopped'` |

### 5.4 Data Leakage
| Scenario | Impact | Handling |
|----------|--------|----------|
| User selects text on banking page → right-click Explain | Sensitive data sent to AI | Check page blocked **before** sending selection; if blocked, show "Cannot process sensitive page" |
| Screenshot captures password field (visible) | Image sent to AI | Detect password fields in screenshot region; blur client-side before send |
| Profile data included in skill prompt on public page | PII leaked | Only inject profile for `Fill form` skill; never for `Explain`, `Translate`, `Draft` on arbitrary pages |
| Action log contains typed values (passwords) | Local log leak | Redact `type` action values for sensitive fields in log entry |

---

## 6. Storage Edge Cases

### 6.1 Quota & Limits
| Scenario | Impact | Handling |
|----------|--------|----------|
| `chrome.storage.local` quota exceeded (5MB) | Save fails | Prune old action logs (keep 100); compress profile; show warning |
| `chrome.storage.session` cleared on SW restart | Agent state lost | Acceptable — user restarts task; session storage is best-effort |
| Corrupted JSON in storage | Parse crash | Wrap all `storage.get` in try/catch; on error, reset key to default |

### 6.2 Sync & Migration
| Scenario | Impact | Handling |
|----------|--------|----------|
| User installs on second machine | No profile/skills | Export/import feature; no cloud sync (privacy) |
| Schema change v1 → v2 | Invalid data | Version stamp in storage; migration function on load |
| Concurrent writes (side panel + background) | Race condition | Use `chrome.storage.local.set` with full object replace; no partial updates |

---

## 7. UI/UX Edge Cases

### 7.1 Side Panel
| Scenario | Impact | Handling |
|----------|--------|----------|
| Panel width too narrow (user resizes) | Layout break | CSS `min-width: 320px`; responsive grid; truncate long text with tooltip |
| Dark/light mode mismatch | Hard to read | Respect `prefers-color-scheme`; CSS variables; test both |
| Long streaming response | UI freezes | Virtualize message list; `requestAnimationFrame` for chunk appends |
| User switches tabs rapidly | Flickering context | Debounce tab-switch context fetch 300ms; show loading skeleton |

### 7.2 Badge Overlay
| Scenario | Impact | Handling |
|----------|--------|----------|
| Badge overlaps click target | User can't click | Badge `pointer-events: none`; offset badge `top: -20px left: -20px` |
| Page has own fixed elements (chat widget) | Z-index war | Use `z-index: 2147483647` (max); if conflict, user can toggle badges off |
| RTL languages | Badge position wrong | Use logical properties: `inset-inline-start`, `inset-block-start` |

### 7.3 Settings & Profile
| Scenario | Impact | Handling |
|----------|--------|----------|
| User pastes invalid API key | Silent failure | Validate on blur: call `models.list`; show green/red indicator |
| Profile field too long (10k chars) | Storage bloat | Client-side max length per field; truncate with warning |
| Import skills JSON malformed | Crash | Validate schema before merge; show line/column error |

---

## 8. YouTube & Content Extraction Edge Cases

### 8.1 YouTube
| Scenario | Impact | Handling |
|----------|--------|----------|
| Shorts URL (`youtube.com/shorts/...`) | Different transcript API | Normalize to `watch?v=` format; use same timedtext endpoint |
| Embed URL (`youtube.com/embed/...`) | No watch page | Extract video ID; fetch transcript directly |
| Age-restricted / private / deleted | No transcript | Detect HTTP 403/404; show "Video not accessible" |
| No captions / auto-generated only | Low quality | Show "Only auto-generated captions available" warning |
| Live stream / premiere | No static transcript | Detect `isLive`; show "Live content not supported" |
| Timestamp links open new tab | UX break | Use `chrome.tabs.update` with `url: "https://youtube.com/watch?v=ID&t=SSS"` |

### 8.2 Article Extraction (Readability)
| Scenario | Impact | Handling |
|----------|--------|----------|
| Paywall / login wall | Empty content | Detect "Subscribe", "Sign in" density; show "Paywall detected — limited summary" |
| Infinite scroll article | Partial content | Scroll to bottom before extraction (max 3 scrolls) |
| Multi-page article | Split content | Detect `rel="next"`; offer "Fetch next page" |
| Non-article page (dashboard, app) | Garbage output | Readability returns low score; fallback to "Not an article — use Page Chat" |
| Very long article (>100k chars) | Token limit | Truncate to 15k chars (middle strategy: start + end) |

---

## 9. Cross-Tab / Multi-Window Edge Cases

| Scenario | Impact | Handling |
|----------|--------|----------|
| Two tabs, both with agent running | Shared background confusion | Agent state keyed by `tabId`; `agentState.tabId` tracks owner |
| User duplicates tab | Duplicate badges | New tab gets fresh scan; old tab unaffected |
| Side panel detached (popped out) | Same behavior | Side panel is per-window; uses `chrome.sidePanel.getOptions({windowId})` |
| Incognito + normal tab | Isolated storage | Separate `chrome.storage` namespaces; no cross-contamination |

---

## 10. Network & Connectivity Edge Cases

| Scenario | Impact | Handling |
|----------|--------|----------|
| Offline → online | Pending requests | Queue failed requests; retry on `window.navigator.onLine` |
| Corporate firewall blocks Gemini | All AI fails | Detect connection error; suggest Groq (different domain) or proxy |
| DNS resolution fails | API unreachable | Show "Check internet connection" not "API error" |
| Slow connection (>30s) | Timeout | Configurable timeout; show "Slow connection — retrying..." |

---

## 11. Permission Edge Cases

| Scenario | Impact | Handling |
|----------|--------|----------|
| User denies `activeTab` / `scripting` | Content scripts fail | On install, request permissions; on deny, show "Permission required" with button to re-request |
| User revokes `host_permissions` for API | API calls fail | Detect 403; guide to `chrome://extensions` → Details → Site access |
| `captureVisibleTab` denied | Screenshot fails | Show "Screen capture permission needed" with instructions |
| Enterprise policy blocks sidePanel | Extension unusable | Detect at load; show "Managed by organization — cannot run" |

---

## 12. Data Validation & Sanitization

| Scenario | Impact | Handling |
|----------|--------|----------|
| Malicious page injects `<script>` in extracted text | XSS in side panel | Always use `textContent` not `innerHTML`; markdown renderer sanitizes |
| AI returns HTML in `reason` field | XSS | Strip tags from all AI text fields before render |
| User skill prompt template has `{{pageContext}}` injection | Prompt injection | Validate skill templates on save; escape `{{ }}` in user input |
| Form filler enters script in input | Page XSS | Set `value` property only; never `innerHTML`; dispatch `input` event |

---

## 13. Accessibility Edge Cases

| Scenario | Impact | Handling |
|----------|--------|----------|
| Screen reader user | Inaccessible badges | Badges have `aria-label="Element 5: Submit button"`; live region for agent proposals |
| Keyboard-only user | Can't approve | All controls focusable; `Enter` = Approve, `Escape` = Stop, `Tab` navigation |
| High contrast mode | Invisible badges | Use `forced-colors: active` media query; badge border `currentColor` |
| Reduced motion | Animation distraction | Respect `prefers-reduced-motion`; disable badge pulse, scroll smooth |

---

## 14. Performance Edge Cases

| Scenario | Impact | Handling |
|----------|--------|----------|
| Page with 50k DOM nodes | Scan >5s | Limit scan to 500 elements; prioritize viewport; show progress "Scanning... 234/500" |
| Memory leak in long session | Tab slows | Periodic `badgeOverlay.cleanup()`; null refs; weak maps for element cache |
| Large action log (1000 steps) | Side panel lag | Virtualize log list; paginate 50/load more |
| Concurrent agent + chat + summary | UI jank | Web Worker for schema validation; debounce UI updates |

---

## 15. Testing Edge Cases (To Verify)

| Category | Test Cases |
|----------|------------|
| **Install/Uninstall** | Fresh install, update from v0.9, disable/enable, uninstall clears storage |
| **Permissions** | Grant all, deny some, revoke after grant, enterprise policy |
| **Navigation** | SPA nav, full reload, back/forward, duplicate tab, incognito |
| **Agent** | 0 steps, 1 step, 20 steps, stop at each step, skip, dry-run, resume after SW sleep |
| **Safety** | Banking domain, login page, password field, OTP field, card field, consequential button, kill switch |
| **AI** | Valid key, invalid key, rate limit, quota, timeout, streaming cutoff, JSON invalid, schema invalid |
| **Content** | Article, YouTube (public/private/shorts/live), paywall, dashboard, empty page, 100k chars |
| **Storage** | Full quota, corrupt JSON, schema migration, export/import roundtrip |
| **UI** | Narrow panel, dark/light, RTL, screen reader, keyboard only, high contrast |
| **Network** | Offline, slow, firewall, DNS fail, online→offline→online |

---

## 16. Decision Log Template (For Implementation)

When hitting an unlisted edge case during dev:

```
Date: YYYY-MM-DD
Scenario: [description]
Component: [file/function]
Decision: [chosen handling]
Rationale: [why]
Follow-up: [test needed / doc update]
```

Add to this file to grow the knowledge base.