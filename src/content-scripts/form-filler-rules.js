const FIELD_RULES = [
  { key: 'name', patterns: [/full[_\s-]?name/i, /^name$/i, /your[_\s-]?name/i, /candidate[_\s-]?name/i, /student[_\s-]?name/i] },
  { key: 'email', patterns: [/e[_\s-]?mail/i, /mail[_\s-]?address/i] },
  { key: 'phone', patterns: [/phone/i, /mobile/i, /tel(ephone)?/i, /contact[_\s-]?number/i] },
  { key: 'college', patterns: [/college/i, /university/i, /school/i, /institution/i, /organisation/i, /organization/i, /company/i] },
  { key: 'location', patterns: [/city/i, /location/i, /address/i, /country/i, /where[_\s-]?do[_\s-]?you[_\s-]?live/i] },
  { key: 'skills', patterns: [/skills?/i, /expertise/i, /technolog(y|ies)/i] },
  { key: 'links', patterns: [/linked[_\s-]?in/i, /github/i, /portfolio/i, /website/i, /profile[_\s-]?url/i, /resume[_\s-]?url/i] }
];

const NON_FILLABLE_INPUT_TYPES = [
  'checkbox',
  'radio',
  'file',
  'hidden',
  'submit',
  'button',
  'reset',
  'image',
  'password'
];

export function matchProfileField(hint) {
  if (!hint) return null;

  for (const rule of FIELD_RULES) {
    if (rule.patterns.some(pattern => pattern.test(hint))) {
      return rule.key;
    }
  }
  return null;
}

export function profileValueFor(key, profile = {}) {
  switch (key) {
    case 'name':
      return profile.name || '';
    case 'email':
      return profile.email || '';
    case 'phone':
      return profile.phone || '';
    case 'college':
      return profile.college || '';
    case 'location':
      return profile.location || '';
    case 'skills':
      return Array.isArray(profile.skills) ? profile.skills.join(', ') : '';
    case 'links':
      return Array.isArray(profile.links) && profile.links.length ? profile.links[0].url : '';
    default:
      return '';
  }
}

export function canFillField(element) {
  if (!element) return false;

  const tag = String(element.tagName || '').toLowerCase();
  if (tag !== 'input' && tag !== 'textarea') return false;

  const type = String(element.type || 'text').toLowerCase();
  if (NON_FILLABLE_INPUT_TYPES.includes(type)) return false;
  if (element.disabled || element.readOnly) return false;

  return true;
}
