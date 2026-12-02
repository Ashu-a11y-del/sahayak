const BADGE_COLORS = {
  default: '#2563eb',
  sensitive: '#7c3aed',
  found: '#dc2626'
};

const HIGHLIGHT_ID = 'sahayak-badge-container';

export class BadgeOverlay {
  constructor() {
    this.container = null;
    this.badges = new Map();
    this.highlightedId = null;
    this.scrollHandler = null;
    this.resizeHandler = null;
  }

  show(actionMap) {
    this.hide();
    if (!actionMap?.elements?.length) return;

    this.container = document.createElement('div');
    this.container.id = HIGHLIGHT_ID;
    this.container.style.cssText = [
      'position: fixed',
      'top: 0',
      'left: 0',
      'width: 100%',
      'height: 100%',
      'pointer-events: none',
      'z-index: 2147483647'
    ].join('; ');

    document.body.appendChild(this.container);

    for (const element of actionMap.elements) {
      const badge = this.createBadge(element);
      this.container.appendChild(badge);
      this.badges.set(element.id, { badge, element });
    }

    this.attachListeners();
  }

  createBadge(element) {
    const badge = document.createElement('div');
    badge.className = 'sahayak-badge';
    badge.dataset.sahayakId = String(element.id);
    badge.textContent = String(element.id);
    badge.style.cssText = [
      'position: fixed',
      `background: ${element.isSensitive ? BADGE_COLORS.sensitive : BADGE_COLORS.default}`,
      'color: white',
      'font-size: 11px',
      'font-weight: bold',
      'font-family: system-ui, sans-serif',
      'padding: 2px 6px',
      'border-radius: 9999px',
      'pointer-events: none',
      'box-shadow: 0 2px 8px rgba(0,0,0,0.3)',
      'white-space: nowrap',
      'transition: transform 0.15s ease, background 0.15s ease'
    ].join('; ');
    this.positionBadge(badge, element);
    return badge;
  }

  positionBadge(badge, element) {
    const rect = element.rect || {};
    const top = (rect.top ?? 0) - 20;
    const left = (rect.left ?? 0) - 20;
    badge.style.top = `${Math.max(0, top)}px`;
    badge.style.left = `${Math.max(0, left)}px`;
  }

  attachListeners() {
    this.scrollHandler = () => this.reposition();
    this.resizeHandler = () => this.reposition();
    window.addEventListener('scroll', this.scrollHandler, true);
    window.addEventListener('resize', this.resizeHandler);
  }

  findElement(element) {
    if (!element?.selector) return null;
    try {
      return document.querySelector(element.selector);
    } catch {
      return null;
    }
  }

  reposition() {
    if (!this.container) return;
    for (const { badge, element } of this.badges.values()) {
      const live = this.findElement(element);
      if (!live) continue;
      const rect = live.getBoundingClientRect();
      element.rect = {
        x: rect.x,
        y: rect.y,
        top: rect.top,
        left: rect.left,
        bottom: rect.bottom,
        right: rect.right,
        width: rect.width,
        height: rect.height
      };
      this.positionBadge(badge, element);
    }
  }

  highlight(targetId) {
    this.resetHighlight();
    const entry = this.badges.get(targetId);
    if (!entry) return false;

    this.highlightedId = targetId;
    entry.badge.style.background = BADGE_COLORS.found;
    entry.badge.style.transform = 'scale(1.6)';
    entry.badge.style.boxShadow = '0 0 0 6px rgba(220,38,38,0.25), 0 2px 8px rgba(0,0,0,0.3)';

    const live = this.findElement(entry.element);
    if (live) {
      live.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
      this.pulse(entry.badge);
    }
    return true;
  }

  pulse(badge) {
    let scale = 1.6;
    let direction = -1;
    const timer = setInterval(() => {
      scale += direction * 0.25;
      if (scale <= 1.2) { direction = 1; }
      if (scale >= 1.9) { direction = -1; }
      badge.style.transform = `scale(${scale.toFixed(2)})`;
    }, 220);
    setTimeout(() => clearInterval(timer), 4000);
  }

  resetHighlight() {
    for (const { badge, element } of this.badges.values()) {
      badge.style.background = element.isSensitive ? BADGE_COLORS.sensitive : BADGE_COLORS.default;
      badge.style.transform = 'scale(1)';
      badge.style.boxShadow = '0 2px 8px rgba(0,0,0,0.3)';
    }
    this.highlightedId = null;
  }

  hide() {
    if (this.scrollHandler) {
      window.removeEventListener('scroll', this.scrollHandler, true);
      this.scrollHandler = null;
    }
    if (this.resizeHandler) {
      window.removeEventListener('resize', this.resizeHandler);
      this.resizeHandler = null;
    }
    if (this.container) {
      this.container.remove();
      this.container = null;
    }
    this.badges.clear();
    this.highlightedId = null;
  }
}
