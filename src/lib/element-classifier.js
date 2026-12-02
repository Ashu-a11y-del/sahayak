export const ELEMENT_TYPES = {
  BUTTON: 'button',
  LINK: 'link',
  TEXT_INPUT: 'text-input',
  TEXTAREA: 'textarea',
  SELECT: 'select',
  CHECKBOX: 'checkbox',
  RADIO: 'radio',
  TAB: 'tab',
  MENU_ITEM: 'menu-item',
  SWITCH: 'switch',
  FILE: 'file',
  SLIDER: 'slider',
  OTHER: 'other'
};

const SENSITIVE_NAME_PATTERNS = [
  { pattern: /pass(word|wd|code)?/, label: 'password' },
  { pattern: /\bpass\b/, label: 'password' },
  { pattern: /otp|one.?time|2fa|mfa|two.?factor/, label: 'one-time code' },
  { pattern: /cvv|cvc|security.?code/, label: 'card security code' },
  { pattern: /card.?num|credit.?card|debit.?card|cc.?num/, label: 'card number' },
  { pattern: /card.?exp|expiry|expiration/, label: 'card expiry' },
  { pattern: /\bpin\b/, label: 'PIN' },
  { pattern: /ssn|social.?security/, label: 'social security number' }
];

const SENSITIVE_AUTOCOMPLETE = [
  'current-password',
  'new-password',
  'one-time-code',
  'otp',
  'cc-number',
  'cc-csc',
  'cc-exp',
  'credit-card'
];

const SENSITIVE_TYPES = ['password'];

function normalize(value) {
  return String(value ?? '').trim().toLowerCase();
}

export function descriptorFromElement(element) {
  const attribute = (name) => {
    if (!element?.getAttribute) return '';
    return normalize(element.getAttribute(name));
  };

  return {
    tag: normalize(element?.tagName),
    type: normalize(element?.type),
    role: attribute('role'),
    name: normalize(element?.name),
    autocomplete: normalize(element?.autocomplete ?? attribute('autocomplete')),
    ariaLabel: attribute('aria-label'),
    placeholder: normalize(element?.placeholder ?? attribute('placeholder')),
    label: normalize(element?.labels?.[0]?.textContent),
    text: normalize(element?.textContent),
    value: normalize(element?.value),
    href: normalize(element?.href),
    inputMode: attribute('inputmode'),
    hasDataSensitive: element?.hasAttribute?.('data-sensitive') === true
  };
}

export function descriptorFromRecord(record) {
  return {
    tag: normalize(record?.tag),
    type: normalize(record?.type),
    role: normalize(record?.role),
    name: normalize(record?.name),
    autocomplete: normalize(record?.autocomplete),
    ariaLabel: normalize(record?.ariaLabel),
    placeholder: normalize(record?.placeholder),
    label: normalize(record?.label),
    text: normalize(record?.text),
    value: normalize(record?.value),
    href: normalize(record?.href),
    inputMode: normalize(record?.inputMode),
    hasDataSensitive: record?.hasDataSensitive === true
  };
}

export function classifyElement(descriptor) {
  const { tag, type, role, href } = descriptor;

  switch (role) {
    case 'tab': return ELEMENT_TYPES.TAB;
    case 'menuitem':
    case 'menuitemcheckbox':
    case 'menuitemradio': return ELEMENT_TYPES.MENU_ITEM;
    case 'switch': return ELEMENT_TYPES.SWITCH;
    case 'checkbox': return ELEMENT_TYPES.CHECKBOX;
    case 'radio': return ELEMENT_TYPES.RADIO;
    case 'textbox':
    case 'searchbox':
    case 'combobox': return ELEMENT_TYPES.TEXT_INPUT;
    case 'slider':
    case 'spinbutton': return ELEMENT_TYPES.SLIDER;
    case 'link': return ELEMENT_TYPES.LINK;
    case 'button': return ELEMENT_TYPES.BUTTON;
    default: break;
  }

  switch (tag) {
    case 'button': return ELEMENT_TYPES.BUTTON;
    case 'a': return href ? ELEMENT_TYPES.LINK : ELEMENT_TYPES.BUTTON;
    case 'textarea': return ELEMENT_TYPES.TEXTAREA;
    case 'select': return ELEMENT_TYPES.SELECT;
    case 'input':
      switch (type) {
        case 'checkbox': return ELEMENT_TYPES.CHECKBOX;
        case 'radio': return ELEMENT_TYPES.RADIO;
        case 'file': return ELEMENT_TYPES.FILE;
        case 'range': return ELEMENT_TYPES.SLIDER;
        case 'submit':
        case 'button':
        case 'reset':
        case 'image': return ELEMENT_TYPES.BUTTON;
        default: return ELEMENT_TYPES.TEXT_INPUT;
      }
    default: return ELEMENT_TYPES.OTHER;
  }
}

export function detectSensitive(rawDescriptor) {
  const descriptor = {
    tag: normalize(rawDescriptor.tag),
    type: normalize(rawDescriptor.type),
    role: normalize(rawDescriptor.role),
    name: normalize(rawDescriptor.name),
    autocomplete: normalize(rawDescriptor.autocomplete),
    ariaLabel: normalize(rawDescriptor.ariaLabel),
    placeholder: normalize(rawDescriptor.placeholder),
    label: normalize(rawDescriptor.label),
    inputMode: normalize(rawDescriptor.inputMode),
    hasDataSensitive: rawDescriptor.hasDataSensitive === true
  };

  const { tag, type, role, name, autocomplete, ariaLabel, placeholder, label, inputMode, hasDataSensitive } = descriptor;

  if (hasDataSensitive) {
    return { sensitive: true, reason: 'marked sensitive by the page' };
  }

  if (SENSITIVE_TYPES.includes(type)) {
    return { sensitive: true, reason: 'password field' };
  }

  if (autocomplete && SENSITIVE_AUTOCOMPLETE.some(token => autocomplete.includes(token))) {
    return { sensitive: true, reason: 'sensitive autocomplete hint' };
  }

  if (name) {
    const match = SENSITIVE_NAME_PATTERNS.find(entry => entry.pattern.test(name));
    if (match) {
      return { sensitive: true, reason: `${match.label} field` };
    }
  }

  const hintText = [ariaLabel, placeholder, label].filter(Boolean).join(' ');
  if (hintText) {
    const match = SENSITIVE_NAME_PATTERNS.find(entry => entry.pattern.test(hintText));
    if (match && (tag === 'input' || tag === 'textarea')) {
      return { sensitive: true, reason: `${match.label} field` };
    }
  }

  if (inputMode === 'numeric' && /card|cvv|cvc/i.test(hintText)) {
    return { sensitive: true, reason: 'card field' };
  }

  if (role === 'textbox' && /password|otp|code/i.test(hintText)) {
    return { sensitive: true, reason: 'credential field' };
  }

  return { sensitive: false, reason: null };
}

export function describeElement(descriptor) {
  const label = descriptor.ariaLabel || descriptor.label || descriptor.placeholder || descriptor.text;
  return label ? label.slice(0, 120) : '';
}

export function analyzeElement(descriptor) {
  const elementType = classifyElement(descriptor);
  const sensitivity = detectSensitive(descriptor);
  return {
    elementType,
    label: describeElement(descriptor),
    isSensitive: sensitivity.sensitive,
    sensitiveReason: sensitivity.reason
  };
}
