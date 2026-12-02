export const STORAGE_KEYS = {
  CREDENTIALS: 'sahayak_credentials',
  PREFERENCES: 'sahayak_preferences',
  PROFILE: 'sahayak_profile',
  SKILLS: 'sahayak_skills',
  ACTION_LOGS: 'sahayak_action_logs',
  AGENT_STATE: 'sahayak_agent_state',
  CURRENT_ACTION_MAP: 'sahayak_current_action_map',
  PENDING_PROPOSAL: 'sahayak_pending_proposal',
  CHAT_HISTORY: 'sahayak_chat_history',
  CURRENT_PAGE_CONTEXT: 'sahayak_current_page_context',
  LAST_SELECTION: 'sahayak_last_selection',
  BLOCKED_SITES: 'sahayak_blocked_sites'
};

export const DEFAULT_PREFERENCES = {
  defaultModel: 'gemini-flash-lite',
  autoScanOnOpen: true,
  showBadges: true,
  maxAgentSteps: 20,
  theme: 'system',
  language: 'english',
  translateLanguage: 'hinglish'
};

export const DEFAULT_PROFILE = {
  name: '',
  college: '',
  skills: [],
  links: [],
  preferredLanguage: 'english',
  preferredTone: 'professional'
};

export const DEFAULT_TRANSLATION_LANGUAGE = 'hinglish';

export const TRANSLATION_LANGUAGES = [
  { id: 'hinglish', label: 'Hinglish' },
  { id: 'hindi', label: 'Hindi' },
  { id: 'english', label: 'English' },
  { id: 'spanish', label: 'Spanish' },
  { id: 'french', label: 'French' },
  { id: 'german', label: 'German' },
  { id: 'portuguese', label: 'Portuguese' },
  { id: 'japanese', label: 'Japanese' },
  { id: 'korean', label: 'Korean' },
  { id: 'chinese', label: 'Chinese' },
  { id: 'arabic', label: 'Arabic' },
  { id: 'russian', label: 'Russian' }
];

export const MAX_CHAT_HISTORY = 20;export const MAX_ACTION_LOGS = 100;
export const MAX_AGENT_HISTORY = 50;
export const MAX_PAGE_CONTEXT_CHARS = 15000;
export const AGENT_STEP_TIMEOUT = 30000;
export const API_REQUEST_TIMEOUT = 30000;
export const MAX_SCANNED_ELEMENTS = 150;
export const MAX_ELEMENTS_IN_PROMPT = 60;
export const MAX_ACTION_MAP_CHARS = 20000;

export const SELECTORS = {
  INTERACTIVE: [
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
    '[data-action]',
    '[contenteditable="true"]'
  ],
  SENSITIVE_INPUT: [
    'input[type="password"]',
    'input[autocomplete*="current-password" i]',
    'input[autocomplete*="new-password" i]',
    'input[autocomplete*="one-time" i]',
    'input[autocomplete*="otp" i]',
    'input[autocomplete*="cc-" i]',
    'input[name*="password" i]',
    'input[name*="pass" i]',
    'input[name*="otp" i]',
    'input[name*="card" i]',
    'input[name*="cvv" i]',
    'input[name*="cvc" i]'
  ],
  CONSEQUENTIAL_BUTTON: [
    'button[type="submit"]',
    'input[type="submit"]',
    'button:has-text(/submit|pay|send|confirm|delete|remove|purchase/i)',
    '[role="button"]:has-text(/submit|pay|send|confirm|delete|remove|purchase/i)'
  ]
};

export const BLOCKED_DOMAIN_PATTERNS = [
  /banking/i,
  /payment/i,
  /checkout/i,
  /upi/i,
  /paytm/i,
  /phonepe/i,
  /gpay/i,
  /creditcard/i,
  /loan/i,
  /insurance/i,
  /crypto/i,
  /wallet/i
];

export const BLOCKED_URL_PATTERNS = [
  /\/login/i,
  /\/signin/i,
  /\/checkout/i,
  /\/payment/i,
  /\/billing/i,
  /\/auth/i,
  /\/verify/i
];

export const SENSITIVE_SCHEMES = ['chrome:', 'edge:', 'brave:', 'about:', 'moz-extension:', 'chrome-extension:'];

export const YOUTUBE_URL_REGEX = /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|v\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/;

export const API_ENDPOINTS = {
  GEMINI: 'https://generativelanguage.googleapis.com/v1beta/models',
  GROQ: 'https://api.groq.com/openai/v1/chat/completions'
};