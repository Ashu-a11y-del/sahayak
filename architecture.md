# Sahayak Architecture Document

## 1. High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           CHROME BROWSER PROCESS                            │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌──────────────┐    ┌─────────────────┐    ┌──────────────────────────┐  │
│  │  Side Panel  │◄───│  Background     │───►│  Content Scripts         │  │
│  │  (UI Layer)  │    │  Service Worker │    │  (Page Interaction)      │  │
│  └──────────────┘    └─────────────────┘    └──────────────────────────┘  │
│         │                    │                         │                    │
│         │                    │                         │                    │
│         ▼                    ▼                         ▼                    │
│  ┌──────────────────────────────────────────────────────────────────────┐  │
│  │                     CHROME EXTENSION APIs                             │  │
│  │  chrome.sidePanel │ chrome.storage │ chrome.scripting │ chrome.tabs   │  │
│  │  chrome.contextMenus │ chrome.runtime │ chrome.action                │  │
│  └──────────────────────────────────────────────────────────────────────┘  │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                         EXTERNAL SERVICES                                   │
├─────────────────────────────────────────────────────────────────────────────┤
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────────────────┐ │
│  │  Gemini API     │  │  Groq API       │  │  YouTube Data API /         │ │
│  │  (Flash-Lite/   │  │  (Text fallback)│  │  Transcript Extraction      │ │
│  │   Flash)        │  │                 │  │                             │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────────┘
```

## 2. Extension Structure (Manifest V3)

```
sahayak/
├── manifest.json
├── background/
│   ├── service-worker.js          # Main background script
│   ├── api-client.js              # AI API communication
│   ├── storage-manager.js         # chrome.storage wrapper
│   ├── safety-guard.js            # Safety rule enforcement
│   ├── agent-controller.js        # Agent loop orchestration
│   └── context-menu-manager.js    # Right-click menu registration
├── sidepanel/
│   ├── sidepanel.html             # Main side panel entry
│   ├── sidepanel.css              # Styles
│   ├── app.js                     # Side panel bootstrap
│   ├── components/
│   │   ├── ChatInterface.js       # Page chat UI
│   │   ├── SummaryView.js         # Article/YouTube summary display
│   │   ├── ActionLog.js           # Agent action history
│   │   ├── AgentControls.js       # Approve/Skip/Stop/Dry-run
│   │   ├── SettingsPanel.js       # API key, preferences
│   │   ├── ProfileEditor.js       # Local profile management
│   │   ├── SkillsManager.js       # Save/import/export skills
│   │   ├── LanguageToggle.js      # English/Hinglish switch
│   │   └── ScreenshotCapture.js   # Visual question UI
│   ├── hooks/
│   │   ├── useChat.js             # Chat state management
│   │   ├── useAgent.js            # Agent loop state
│   │   └── useStorage.js          # Reactive storage access
│   └── utils/
│       ├── markdown-renderer.js   # Safe markdown rendering
│       └── timestamp-parser.js    # YouTube chapter timestamps
├── content-scripts/
│   ├── page-reader.js             # DOM extraction, Readability.js
│   ├── element-scanner.js         # Interactive element detection
│   ├── action-executor.js         # Click, type, select, scroll
│   ├── badge-overlay.js           # Numbered element badges
│   ├── screenshot-helper.js       # Visible area capture assist
│   └── form-filler.js             # Profile-based form filling
├── lib/
│   ├── readability.js             # Mozilla Readability (bundled)
│   ├── schema-validator.js        # JSON schema validation
│   └── error-handler.js           # Graceful error handling
├── shared/
│   ├── types.ts                   # Shared TypeScript interfaces
│   ├── constants.js               # Action types, limits, selectors
│   └── prompts/
│       ├── system-prompts.js      # AI system prompts
│       ├── summarization.js       # Summary prompt templates
│       ├── chat.js                # Page chat prompts
│       ├── agent-loop.js          # Agent decision prompts
│       ├── skills.js              # Skill execution prompts
│       └── safety.js              # Safety classification prompts
├── assets/
│   ├── icons/                     # Extension icons
│   └── styles/                    # Shared CSS variables
└── tests/
    ├── unit/
    ├── integration/
    └── e2e/
```

## 3. Core Modules & Responsibilities

### 3.1 Background Service Worker (`background/service-worker.js`)

**Lifecycle**: Persistent (Manifest V3 service worker)

**Responsibilities**:
- Extension entry point and event routing
- Side panel open/close management
- Message passing between side panel ↔ content scripts
- API key management and validation
- Rate limiting and model fallback logic
- Agent loop orchestration (state machine)
- Safety rule evaluation before action execution
- Progress persistence across worker sleep/wake
- Context menu creation and click handling

**Key State**:
```javascript
{
  apiKey: string | null,
  currentModel: 'gemini-flash-lite' | 'gemini-flash' | 'groq',
  agentState: 'idle' | 'running' | 'paused' | 'stopped',
  agentTask: AgentTask | null,
  actionMap: ActionMap | null,
  stepCount: number,
  maxSteps: 20,
  pendingApproval: ActionProposal | null
}
```

### 3.2 Side Panel Application (`sidepanel/app.js`)

**Framework**: Vanilla JS with lightweight component system (no build step required)

**Views** (switched via tabs or routes):
1. **Chat** - Page-grounded conversation
2. **Summarize** - Article/YouTube summarization
3. **Agent** - Browser automation with approval
4. **Skills** - One-click prompt recipes
5. **Settings** - API key, language, profile
6. **Profile** - Local user data editor
7. **Log** - Action history viewer

**Communication**:
- `chrome.runtime.sendMessage` → Background
- `chrome.runtime.onMessage` ← Background events
- Direct content script messaging for page data

### 3.3 Content Scripts

#### `content-scripts/page-reader.js`
- Inject Readability.js clone
- Extract article content: `document.cloneNode(true)` → Readability → `{title, textContent, html}`
- Extract YouTube video ID from URL/player
- Provide `getPageContext()` for chat grounding
- Listen for selection changes for right-click actions

#### `content-scripts/element-scanner.js`
- Scan DOM for interactive elements:
  ```javascript
  const SELECTORS = [
    'button:not([disabled])',
    'a[href]',
    'input:not([type="hidden"]):not([disabled])',
    'textarea:not([disabled])',
    'select:not([disabled])',
    '[role="button"]:not([aria-disabled="true"])',
    '[role="checkbox"]:not([aria-disabled="true"])',
    '[role="menuitem"]',
    '[role="tab"]',
    '[onclick]',
    '[data-action]'
  ];
  ```
- Assign stable numeric IDs per scan
- Compute bounding boxes for badge positioning
- Generate compact ActionMap for AI:
  ```typescript
  interface ActionMap {
    elements: Array<{
      id: number;
      tag: string;
      type?: string;
      role?: string;
      text: string;
      placeholder?: string;
      value?: string;
      options?: string[];      // for select
      checked?: boolean;       // for checkbox
      href?: string;           // for links
      rect: DOMRect;
      selector: string;        // unique CSS selector for re-targeting
      isSensitive: boolean;    // password, OTP, card fields
    }>;
    pageUrl: string;
    pageTitle: string;
    timestamp: number;
  }
  ```

#### `content-scripts/action-executor.js`
- Execute approved actions via injected script:
  ```javascript
  const actions = {
    click: (el) => el.click(),
    type: (el, value) => { el.focus(); el.value = value; el.dispatchEvent(new Event('input', {bubbles: true})); },
    select: (el, value) => { el.value = value; el.dispatchEvent(new Event('change', {bubbles: true})); },
    scroll: (el) => el.scrollIntoView({behavior: 'smooth', block: 'center'}),
    done: () => {}
  };
  ```
- Return execution result + new page state

#### `content-scripts/badge-overlay.js`
- Create absolutely positioned numbered badges
- Use `chrome.runtime.getURL('assets/badge.svg')` for styling
- Clean up on page navigation or rescan

#### `content-scripts/form-filler.js`
- Map profile fields to form inputs using heuristics:
  - `name` → `[autocomplete="name"]`, `[name*="name" i]`
  - `email` → `[autocomplete="email"]`, `[type="email"]`
  - `phone` → `[autocomplete="tel"]`, `[type="tel"]`
  - `college` → `[autocomplete="organization"]`, `[name*="college" i]`
  - `skills` → `[name*="skill" i]`, `textarea`
- Respect `isSensitive` flag from scanner

### 3.4 AI Integration Layer (`background/api-client.js`)

**Model Hierarchy**:
1. **Primary**: Gemini Flash-Lite (free tier, fast, multimodal)
2. **Escalation**: Gemini Flash (harder reasoning, image analysis)
3. **Fallback**: Groq (Llama-3.1-70B/8B, text-only)

**Request Flow**:
```
User Request
    │
    ▼
Select Model (based on task type, history, rate limits)
    │
    ▼
Build Prompt (system + context + user input)
    │
    ▼
Call API with timeout (30s default)
    │
    ├── Success → Parse & validate JSON → Return
    │
    ├── Rate Limit (429) → Wait (exponential backoff) → Retry (max 3)
    │
    ├── Quota Exceeded → Fallback to next model → Retry
    │
    └── Other Error → User-friendly message → Log
```

**Structured Output Enforcement**:
- All AI responses requiring code execution use JSON Schema validation
- Agent decisions: strict schema with `action`, `targetId`, `value`, `reason`
- Summarization: schema with `tldr`, `keyPoints[]`, `nextSteps[]`
- Skills: schema matching skill definition

### 3.5 Agent Controller (`background/agent-controller.js`)

**State Machine**:
```
IDLE ──startTask──► SCANNING ──mapReady──► REASONING ──proposal──► AWAITING_APPROVAL
    ▲                                                                    │
    │                                                                    ▼
    └──────────────────────── done/stop ───────────────────────── EXECUTING ──result──► SCANNING
```

**Loop Steps**:
1. **Scan**: Message content script → get ActionMap
2. **Reason**: Send ActionMap + task + history to AI → get ActionProposal
3. **Present**: Show proposal in side panel (type, target badge, value, reason)
4. **Wait**: User clicks Approve / Skip / Stop
5. **Execute**: If Approve → message content script → get result
6. **Persist**: Save step to action log, update step count
7. **Check**: Done? Max steps? Stop requested? → Loop or terminate

**Persistence**:
- Save `AgentState` to `chrome.storage.session` (survives SW sleep)
- Restore on `chrome.runtime.onStartup` / message from side panel

### 3.6 Safety Guard (`background/safety-guard.js`)

**Page-Level Blocks** (deterministic, runs before any AI call):
```javascript
const BLOCKED_DOMAINS = [
  /banking/i, /payment/i, /upi/i, /paytm/i, /phonepe/i, /gpay/i,
  /creditcard/i, /loan/i, /insurance/i, /crypto/i, /wallet/i
];
const BLOCKED_URL_PATTERNS = [
  /\/login/, /\/signin/, /\/checkout/, /\/payment/, /\/billing/
];

function isPageBlocked(url: string): boolean {
  return BLOCKED_DOMAINS.some(r => r.test(url)) || 
         BLOCKED_URL_PATTERNS.some(r => r.test(url));
}
```

**Field-Level Blocks** (enforced in action-executor):
- `input[type="password"]` → always block
- `input[autocomplete*="one-time"]` / `input[autocomplete*="otp"]` → block
- `input[autocomplete*="cc-"]` / `[name*="card" i]` / `[name*="cvv" i]` → block
- Elements with `isSensitive: true` from scanner → block

**Consequential Action Confirmation**:
- Buttons matching `/submit|pay|send|confirm|delete|remove|purchase/i` → require second confirmation
- Show modal: "This action may have consequences. Are you sure?"

**Kill Switch**:
- Global `STOP` button in side panel header
- Sets `agentState = 'stopped'`, clears pending approval
- Content script receives `abort` message

## 4. Data Flow Diagrams

### 4.1 Article Summarization Flow

```
User clicks "Summarize Page" in side panel
         │
         ▼
Side Panel → Background: {type: 'SUMMARIZE_PAGE', url}
         │
         ▼
Background → Content Script (page-reader): {type: 'EXTRACT_ARTICLE'}
         │
         ▼
Content Script: Run Readability → {title, text, html}
         │
         ▼
Background: Build prompt (system + article text + language)
         │
         ▼
Background → AI API (Gemini Flash-Lite)
         │
         ▼
AI Response → Validate JSON schema
         │
         ▼
Background → Side Panel: {type: 'SUMMARY_RESULT', data}
         │
         ▼
Side Panel: Render SummaryView (TL;DR, Key Points, Next Steps)
```

### 4.2 Page Chat Flow

```
User types question in ChatInterface
         │
         ▼
Side Panel → Background: {type: 'PAGE_CHAT', question, history}
         │
         ▼
Background → Content Script: {type: 'GET_PAGE_CONTEXT', maxChars: 15000}
         │
         ▼
Content Script: Extract visible text (headings, paragraphs, lists)
         │
         ▼
Background: Build grounded prompt (system + page context + question + history)
         │
         ▼
Background → AI API (streaming if supported)
         │
         ▼
Background → Side Panel: {type: 'CHAT_STREAM_CHUNK', text} (multiple)
         │
         ▼
Side Panel: Append to message, auto-scroll
```

### 4.3 Agent Loop Flow (Single Step)

```
User: "Fill the internship application"
         │
         ▼
Side Panel → Background: {type: 'START_AGENT_TASK', instruction}
         │
         ▼
Background: agentState = RUNNING, stepCount = 0
         │
         ▼
Background → Content Script: {type: 'SCAN_ELEMENTS'}
         │
         ▼
Content Script → Background: {type: 'ACTION_MAP', elements: [...]}
         │
         ▼
Background: Build agent prompt (task + actionMap + history + profile)
         │
         ▼
Background → AI API: Get next action (strict JSON)
         │
         ▼
AI Response: {action: 'click', targetId: 5, reason: 'Submit button'}
         │
         ▼
Background: Validate against safety rules
         │
         ▼
Background → Side Panel: {type: 'ACTION_PROPOSAL', proposal}
         │
         ▼
Side Panel: Show AgentControls with proposal details
         │
         ▼
User clicks: [Approve] [Skip] [Stop]
         │
         ▼
Side Panel → Background: {type: 'USER_DECISION', decision: 'approve'}
         │
         ▼
Background → Content Script: {type: 'EXECUTE_ACTION', action}
         │
         ▼
Content Script: Execute → {type: 'ACTION_RESULT', success, newState}
         │
         ▼
Background: Log step, increment stepCount, check done/maxSteps
         │
         ▼
Background → Side Panel: {type: 'STEP_COMPLETE', logEntry}
         │
         ▼
Loop back to SCAN_ELEMENTS or terminate
```

### 4.4 Screenshot Q&A Flow

```
User clicks "Ask about Screen" → Side Panel opens ScreenshotCapture
         │
         ▼
User selects region / clicks "Capture Full Tab"
         │
         ▼
Side Panel → Background: {type: 'CAPTURE_SCREENSHOT', region?}
         │
         ▼
Background → chrome.tabs.captureVisibleTab → dataUrl
         │
         ▼
Background: Compress/resize if needed (max 4MB for Gemini)
         │
         ▼
User types question: "What does this error mean?"
         │
         ▼
Side Panel → Background: {type: 'VISUAL_QA', image: dataUrl, question}
         │
         ▼
Background → AI API (Gemini Flash - multimodal)
         │
         ▼
AI Response → Background → Side Panel: {type: 'VISUAL_QA_RESULT', answer}
         │
         ▼
Side Panel: Display answer in chat-style bubble
```

## 5. Storage Schema

### 5.1 `chrome.storage.local` (Persistent)

```typescript
interface LocalStorage {
  // User profile
  profile: {
    name: string;
    college: string;
    skills: string[];
    links: {label: string, url: string}[];
    preferredLanguage: 'english' | 'hinglish';
    preferredTone: 'professional' | 'casual' | 'concise';
    updatedAt: number;
  };

  // API credentials (encrypted in future)
  credentials: {
    geminiApiKey: string;        // User-provided
    groqApiKey?: string;         // Optional fallback
  };

  // Saved skills
  skills: Skill[];

  // User preferences
  preferences: {
    defaultModel: 'gemini-flash-lite' | 'gemini-flash' | 'groq';
    autoScanOnOpen: boolean;
    showBadges: boolean;
    maxAgentSteps: number;
    theme: 'light' | 'dark' | 'system';
  };

  // Action logs (last 100)
  actionLogs: ActionLogEntry[];
}

interface Skill {
  id: string;                    // UUID
  name: string;
  description: string;
  prompt: string;                // Template with {{pageContext}}, {{selection}}
  category: 'explain' | 'translate' | 'draft' | 'summarize' | 'custom';
  createdAt: number;
  updatedAt: number;
}

interface ActionLogEntry {
  id: string;
  taskId: string;
  step: number;
  timestamp: number;
  proposal: ActionProposal;
  decision: 'approve' | 'skip' | 'stop';
  result?: ActionResult;
  error?: string;
}
```

### 5.2 `chrome.storage.session` (Ephemeral, survives SW sleep)

```typescript
interface SessionStorage {
  agentState: AgentState | null;
  currentActionMap: ActionMap | null;
  pendingProposal: ActionProposal | null;
  chatHistory: ChatMessage[];
  currentPageContext: PageContext | null;
}
```

## 6. Communication Protocol

### 6.1 Message Types (Background ↔ Side Panel)

```typescript
// Side Panel → Background
type ToBackground =
  | {type: 'GET_SETTINGS'}
  | {type: 'SAVE_SETTINGS', settings: Partial<Preferences>}
  | {type: 'VALIDATE_API_KEY', key: string}
  | {type: 'SUMMARIZE_PAGE', url: string}
  | {type: 'SUMMARIZE_YOUTUBE', url: string}
  | {type: 'PAGE_CHAT', question: string, history: ChatMessage[]}
  | {type: 'EXPLAIN_SELECTION', text: string}
  | {type: 'TRANSLATE_SELECTION', text: string, targetLang: string}
  | {type: 'DRAFT_REPLY', text: string, context: string}
  | {type: 'VISUAL_QA', image: string, question: string}
  | {type: 'START_AGENT_TASK', instruction: string}
  | {type: 'USER_DECISION', decision: 'approve' | 'skip' | 'stop'}
  | {type: 'GET_PROFILE'}
  | {type: 'SAVE_PROFILE', profile: Profile}
  | {type: 'SAVE_SKILL', skill: Skill}
  | {type: 'DELETE_SKILL', id: string}
  | {type: 'EXPORT_SKILLS'}
  | {type: 'IMPORT_SKILLS', skills: Skill[]}
  | {type: 'GET_ACTION_LOGS'}
  | {type: 'CLEAR_ACTION_LOGS'};

// Background → Side Panel
type FromBackground =
  | {type: 'SETTINGS', settings: Settings}
  | {type: 'API_KEY_VALID', valid: boolean}
  | {type: 'SUMMARY_RESULT', data: Summary}
  | {type: 'CHAT_STREAM_CHUNK', text: string}
  | {type: 'CHAT_COMPLETE', message: ChatMessage}
  | {type: 'CHAT_ERROR', error: string}
  | {type: 'ACTION_PROPOSAL', proposal: ActionProposal}
  | {type: 'STEP_COMPLETE', logEntry: ActionLogEntry}
  | {type: 'AGENT_COMPLETE', summary: string}
  | {type: 'AGENT_ERROR', error: string}
  | {type: 'VISUAL_QA_RESULT', answer: string}
  | {type: 'PROFILE', profile: Profile}
  | {type: 'SKILLS_LIST', skills: Skill[]}
  | {type: 'ACTION_LOGS', logs: ActionLogEntry[]}
  | {type: 'ERROR', message: string, code: string};
```

### 6.2 Message Types (Background ↔ Content Scripts)

```typescript
// Background → Content Script
type ToContent =
  | {type: 'EXTRACT_ARTICLE'}
  | {type: 'GET_PAGE_CONTEXT', maxChars: number}
  | {type: 'SCAN_ELEMENTS'}
  | {type: 'EXECUTE_ACTION', action: ActionProposal}
  | {type: 'CAPTURE_SCREENSHOT', region?: DOMRect}
  | {type: 'HIGHLIGHT_ELEMENT', targetId: number}
  | {type: 'REMOVE_BADGES'}
  | {type: 'FILL_FORM', fieldMap: Record<string, string>}
  | {type: 'ABORT_AGENT'};

// Content Script → Background
type FromContent =
  | {type: 'ARTICLE_CONTENT', data: ArticleData}
  | {type: 'PAGE_CONTEXT', text: string, metadata: PageMetadata}
  | {type: 'ACTION_MAP', elements: ActionMapElement[]}
  | {type: 'ACTION_RESULT', success: boolean, newState?: PageState, error?: string}
  | {type: 'SCREENSHOT_DATA', dataUrl: string}
  | {type: 'ELEMENT_HIGHLIGHTED', targetId: number}
  | {type: 'FORM_FILLED', results: Record<string, boolean>};
```

## 7. Security Architecture

### 7.1 Content Security Policy (manifest.json)

```json
{
  "content_security_policy": {
    "extension_pages": "script-src 'self'; object-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' https://generativelanguage.googleapis.com https://api.groq.com https://www.youtube.com"
  }
}
```

### 7.2 API Key Protection
- Never logged, never sent to content scripts
- Stored only in `chrome.storage.local` (encrypted in v2)
- Background worker only holder
- Requests proxied through background

### 7.3 Data Minimization
- Page context truncated to 15k chars before AI
- Screenshots compressed to <4MB
- No private pages sent (safety guard blocks)
- Profile data never leaves device unless user uses skill that includes it

### 7.4 Input Validation
- All AI JSON responses validated against schemas
- Action proposals checked against current ActionMap
- Element selectors re-verified before execution
- XSS prevention: `textContent` only, no `innerHTML` in UI

## 8. Error Handling & Resilience

### 8.1 Error Categories

| Category | Handling |
|----------|----------|
| Network/API timeout | Retry 2x with backoff, then fallback model |
| Rate limit (429) | Wait `Retry-After` header or exponential backoff (1s, 2s, 4s) |
| Quota exceeded | Switch to fallback model, notify user |
| Invalid JSON from AI | Log raw response, request regeneration (max 2x) |
| Content script disconnected | Re-inject via `chrome.scripting.executeScript` |
| Service worker killed | Restore from `chrome.storage.session` |
| Permission denied | Guide user to grant permissions |

### 8.2 User-Facing Error States
- Toast notifications for transient errors
- Inline error in chat/summary views with "Retry" button
- Agent panel shows "Paused - click to resume" on recoverable errors
- Settings page shows API key validation status

## 9. Performance Considerations

### 9.1 Content Script Injection
- `run_at: "document_idle"` for page-reader
- `run_at: "document_end"` for element-scanner (after DOM ready)
- Lazy inject action-executor only when agent starts

### 9.2 Memory Management
- ActionMap cleared on navigation (`chrome.tabs.onUpdated`)
- Badge overlay removed on unload
- Chat history limited to 20 messages
- Screenshots not stored, only transient

### 9.3 API Optimization
- Flash-Lite for 90% of requests
- Flash only for: screenshot Q&A, complex agent reasoning
- Groq for: simple text tasks when Gemini rate limited
- Prompt caching via identical system prompts

## 10. Deployment Architecture

### 10.1 Build Process
```bash
# No bundler required for core (vanilla JS)
# Optional: esbuild for TypeScript → JS if using TS

npm run build
# 1. TypeScript compilation (if used)
# 2. Copy manifest.json, assets to dist/
# 3. Bundle Readability.js into lib/
# 4. Zip dist/ for GitHub Release
```

### 10.2 GitHub Release Artifacts
- `sahayak-v{X.Y.Z}.zip` - Load unpacked installable
- Source code in repo
- Release notes with changelog

### 10.3 GitHub Pages Landing Site
- Static site in `/docs` or `gh-pages` branch
- `index.html` with features, screenshots, install instructions
- Links to GitHub Releases, Issues, Discussions

## 11. Testing Strategy

### 11.1 Unit Tests (Vitest)
- `safety-guard.test.ts` - Page/field blocking logic
- `schema-validator.test.ts` - JSON schema validation
- `storage-manager.test.ts` - Storage wrappers
- `prompt-templates.test.ts` - Prompt building

### 11.2 Integration Tests
- Background ↔ Side panel messaging
- Background ↔ Content script messaging
- API client model fallback chain
- Agent loop state machine

### 11.3 E2E Tests (Playwright + Chrome Extension)
- Load extension → Open side panel → Summarize article
- Right-click Explain → Verify side panel result
- Agent task on test page → Approve steps → Verify completion
- Safety blocks on mock banking page

### 11.4 Manual Test Checklist (Per Week)
- Week 1: Extension loads, side panel opens, API key saved, summarization works, language toggle
- Week 2: Page chat grounded, right-click actions, screenshot Q&A, rate limit handling
- Week 3: Element scanning, action map, agent loop, approval flow, practice tasks
- Week 4: Profile memory, skills CRUD, export/import, safety blocks, release package

## 12. Future Extensibility Points

| Feature | Extension Point |
|---------|----------------|
| New AI providers | `APIClient.registerProvider()` |
| Custom action types | `ActionExecutor.registerAction()` |
| Skill categories | `SkillsManager.registerCategory()` |
| Safety rules | `SafetyGuard.addRule()` |
| Side panel views | `App.registerView()` |
| Content extractors | `PageReader.registerExtractor()` |

## 13. Risk Mitigation

| Risk | Mitigation |
|------|------------|
| Manifest V3 service worker limits | Use `chrome.storage.session` for persistence; keep SW lightweight |
| AI hallucination in agent | Strict JSON schemas; human approval; dry-run mode |
| YouTube API changes | Graceful degradation; transcript extraction fallback |
| Chrome API changes | Abstract behind managers; feature detection |
| User data privacy | Local-only storage; no telemetry; clear data deletion |
| Extension store rejection | Follow MV3 best practices; minimal permissions; clear privacy policy |

## 14. File: manifest.json (Reference)

```json
{
  "manifest_version": 3,
  "name": "Sahayak",
  "version": "1.0.0",
  "description": "Your browser side-panel AI agent - read, understand, act with approval",
  "icons": {
    "16": "assets/icons/icon-16.png",
    "32": "assets/icons/icon-32.png",
    "48": "assets/icons/icon-48.png",
    "128": "assets/icons/icon-128.png"
  },
  "action": {
    "default_title": "Open Sahayak",
    "default_icon": "assets/icons/icon-32.png"
  },
  "side_panel": {
    "default_path": "sidepanel/sidepanel.html"
  },
  "background": {
    "service_worker": "background/service-worker.js",
    "type": "module"
  },
  "content_scripts": [
    {
      "matches": ["<all_urls>"],
      "js": ["content-scripts/page-reader.js"],
      "run_at": "document_idle",
      "all_frames": false
    },
    {
      "matches": ["<all_urls>"],
      "js": ["content-scripts/element-scanner.js"],
      "run_at": "document_end",
      "all_frames": false
    }
  ],
  "permissions": [
    "sidePanel",
    "storage",
    "scripting",
    "activeTab",
    "tabs",
    "contextMenus",
    "downloads"
  ],
  "host_permissions": [
    "https://generativelanguage.googleapis.com/*",
    "https://api.groq.com/*",
    "https://www.youtube.com/*"
  ],
  "content_security_policy": {
    "extension_pages": "script-src 'self'; object-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' https://generativelanguage.googleapis.com https://api.groq.com https://www.youtube.com"
  },
  "web_accessible_resources": [
    {
      "resources": ["assets/badge.svg", "assets/icons/*"],
      "matches": ["<all_urls>"]
    }
  ],
  "options_ui": {
    "page": "sidepanel/sidepanel.html#settings",
    "open_in_tab": false
  }
}
```

---

*This architecture document serves as the technical blueprint for the 4-week Sahayak build. Each week's deliverables map directly to the modules and flows described above.*