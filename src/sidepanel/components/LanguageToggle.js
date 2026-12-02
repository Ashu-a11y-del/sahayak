import { Language } from '../../shared/types.js';

/**
 * @param {{container?: HTMLElement, language?: string, onChange?: (language: string) => void}} options
 */
export class LanguageToggle {
  constructor(options = {}) {
    const { container, language = Language.ENGLISH, onChange } = options;
    this.container = container;
    this.language = language;
    this.onChange = onChange;
    this.render();
  }

  setLanguage(language) {
    this.language = language;
    if (this.select) this.select.value = language;
  }

  render() {
    this.container.innerHTML = `
      <label class="sr-only" for="languageToggle">Response language</label>
      <select id="languageToggle" class="language-toggle" aria-label="Response language">
        <option value="${Language.ENGLISH}">English</option>
        <option value="${Language.HINGLISH}">Hinglish</option>
      </select>
    `;

    this.select = this.container.querySelector('#languageToggle');
    this.select.value = this.language;

    this.select.addEventListener('change', () => {
      this.language = this.select.value;
      if (typeof this.onChange === 'function') {
        this.onChange(this.language);
      }
    });
  }
}
