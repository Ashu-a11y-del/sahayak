import { DEFAULT_PREFERENCES, TRANSLATION_LANGUAGES } from '../../shared/constants.js';
import { escapeHtml } from '../utils/escape.js';
import { showToast } from '../utils/toast.js';

export class SettingsPanel {
  constructor({ container, language, settings, credentials, blockedSites, onSaveSettings, onSaveBlockedSites, onClearCredential, onValidateApiKey }) {
    this.container = container;
    this.language = language;
    this.settings = { ...DEFAULT_PREFERENCES, ...settings };
    this.credentials = { hasGeminiKey: false, hasGroqKey: false, ...credentials };
    this.blockedSites = Array.isArray(blockedSites) ? [...blockedSites] : [];
    this.onSaveSettings = onSaveSettings;
    this.onSaveBlockedSites = onSaveBlockedSites;
    this.onClearCredential = onClearCredential;
    this.onValidateApiKey = onValidateApiKey;
    this.render();
  }

  updateLanguage(language) {
    this.language = language;
    this.render();
  }

  render() {
    this.container.innerHTML = `
      <div class="settings-panel">
        <section class="settings-section card">
          <h3 class="card-title">API Keys</h3>
          <p class="text-muted text-sm mb-12">Your keys are stored locally in this browser and are never sent to our servers.</p>

          <div class="form-group">
            <label class="label" for="geminiKey">Gemini API Key <span class="text-sm text-muted">(required)</span></label>
            <div class="input-wrapper">
              <input type="password" id="geminiKey" class="input" placeholder="${this.credentials.hasGeminiKey ? 'Saved - type a new key to replace it' : 'Enter your Gemini API key'}" value="">
              <button id="toggleGeminiKey" class="btn btn-ghost btn-sm" type="button">Show</button>
            </div>
            <div class="form-actions mt-8">
              <button id="validateGeminiKey" class="btn btn-secondary btn-sm" type="button">Validate key</button>
              <button id="clearGeminiKey" class="btn btn-ghost btn-sm" type="button" ${this.credentials.hasGeminiKey ? '' : 'disabled'}>Remove saved key</button>
            </div>
            <p id="geminiKeyStatus" class="text-sm mt-4" role="status">${this.credentials.hasGeminiKey ? 'A Gemini key is saved on this device.' : 'No Gemini key saved yet.'}</p>
          </div>

          <div class="form-group mt-16">
            <label class="label" for="groqKey">Groq API Key <span class="text-sm text-muted">(optional, fallback)</span></label>
            <div class="input-wrapper">
              <input type="password" id="groqKey" class="input" placeholder="${this.credentials.hasGroqKey ? 'Saved - type a new key to replace it' : 'Enter your Groq API key'}" value="">
              <button id="toggleGroqKey" class="btn btn-ghost btn-sm" type="button">Show</button>
            </div>
            <button id="clearGroqKey" class="btn btn-ghost btn-sm mt-8" type="button" ${this.credentials.hasGroqKey ? '' : 'disabled'}>Remove saved key</button>
          </div>
        </section>

        <section class="settings-section card mt-16">
          <h3 class="card-title">Preferences</h3>

          <div class="form-group">
            <label class="label" for="defaultModel">Default Model</label>
            <select id="defaultModel" class="input">
              <option value="gemini-flash-lite" ${this.settings.defaultModel === 'gemini-flash-lite' ? 'selected' : ''}>Gemini Flash-Lite (fast, free)</option>
              <option value="gemini-flash" ${this.settings.defaultModel === 'gemini-flash' ? 'selected' : ''}>Gemini Flash (better reasoning)</option>
              <option value="groq" ${this.settings.defaultModel === 'groq' ? 'selected' : ''}>Groq (text only, fallback)</option>
            </select>
          </div>

          <div class="form-group mt-12">
            <label class="label" for="defaultLanguage">Default Language</label>
            <select id="defaultLanguage" class="input">
              <option value="english" ${this.settings.language === 'english' ? 'selected' : ''}>English</option>
              <option value="hinglish" ${this.settings.language === 'hinglish' ? 'selected' : ''}>Hinglish</option>
            </select>
          </div>

          <div class="form-group mt-12">
            <label class="label" for="translateLanguage">Translate Language</label>
            <select id="translateLanguage" class="input">
              ${TRANSLATION_LANGUAGES.map(item => `
                <option value="${escapeHtml(item.id)}" ${this.settings.translateLanguage === item.id ? 'selected' : ''}>${escapeHtml(item.label)}</option>
              `).join('')}
            </select>
            <p class="text-sm text-muted mt-4">Used by the right-click Translate action when no language is picked from the menu.</p>
          </div>

          <div class="form-group mt-12">
            <label class="label">
              <input type="checkbox" id="autoScan" ${this.settings.autoScanOnOpen ? 'checked' : ''}>
              Auto-scan elements on page load
            </label>
          </div>

          <div class="form-group mt-12">
            <label class="label">
              <input type="checkbox" id="showBadges" ${this.settings.showBadges ? 'checked' : ''}>
              Show numbered badges on elements
            </label>
          </div>

          <div class="form-group mt-12">
            <label class="label" for="maxSteps">Max Agent Steps</label>
            <input type="number" id="maxSteps" class="input" value="${escapeHtml(String(this.settings.maxAgentSteps || 20))}" min="5" max="100" style="width: 100px;">
          </div>

          <div class="form-group mt-12">
            <label class="label" for="theme">Theme</label>
            <select id="theme" class="input">
              <option value="system" ${this.settings.theme === 'system' ? 'selected' : ''}>System</option>
              <option value="light" ${this.settings.theme === 'light' ? 'selected' : ''}>Light</option>
              <option value="dark" ${this.settings.theme === 'dark' ? 'selected' : ''}>Dark</option>
            </select>
          </div>

          <div class="form-actions mt-16">
            <button id="saveSettingsBtn" class="btn btn-primary">Save Settings</button>
          </div>
        </section>

        <section class="settings-section card mt-16">
          <h3 class="card-title">Blocked sites</h3>
          <p class="text-muted text-sm mb-12">Sahayak never sends page content or runs the agent on these domains.</p>
          <div class="form-group">
            <label class="label" for="blockedSiteInput">Add a domain</label>
            <div class="input-wrapper">
              <input type="text" id="blockedSiteInput" class="input" placeholder="example.com">
              <button id="addBlockedSiteBtn" class="btn btn-secondary btn-sm" type="button">Add</button>
            </div>
          </div>
          <div id="blockedSitesList" class="blocked-sites-list mt-8"></div>
        </section>

        <section class="settings-section card mt-16">
          <h3 class="card-title">Profile</h3>
          <div id="profileEditorContainer"></div>
        </section>

        <div class="divider mt-16"></div>

        <section class="settings-section card">
          <h3 class="card-title">Danger Zone</h3>
          <button id="clearDataBtn" class="btn btn-danger">Clear all local data</button>
          <p class="text-sm text-muted mt-4">This removes API keys, profile, skills, blocked sites and action logs.</p>
        </section>
      </div>
    `;

    this.setupEventListeners();
    this.renderBlockedSites();
  }

  setupEventListeners() {
    const on = (selector, event, handler) => {
      const el = this.container.querySelector(selector);
      if (el) el.addEventListener(event, handler);
    };

    on('#toggleGeminiKey', 'click', () => this.togglePassword('geminiKey', '#toggleGeminiKey'));
    on('#toggleGroqKey', 'click', () => this.togglePassword('groqKey', '#toggleGroqKey'));
    on('#validateGeminiKey', 'click', () => this.validateGemini());
    on('#clearGeminiKey', 'click', () => this.clearCredential('gemini'));
    on('#clearGroqKey', 'click', () => this.clearCredential('groq'));
    on('#saveSettingsBtn', 'click', () => this.saveSettings());
    on('#addBlockedSiteBtn', 'click', () => this.addBlockedSite());
    on('#clearDataBtn', 'click', () => this.clearAllData());
  }

  togglePassword(inputId, buttonSelector) {
    const input = this.container.querySelector(`#${inputId}`);
    const button = this.container.querySelector(buttonSelector);
    if (!input || !button) return;

    if (input.type === 'password') {
      input.type = 'text';
      button.textContent = 'Hide';
    } else {
      input.type = 'password';
      button.textContent = 'Show';
    }
  }

  async validateGemini() {
    const key = this.container.querySelector('#geminiKey').value.trim();
    const statusEl = this.container.querySelector('#geminiKeyStatus');

    if (!key) {
      statusEl.textContent = 'Enter a key first';
      statusEl.style.color = 'var(--warning)';
      return;
    }

    statusEl.textContent = 'Validating...';
    statusEl.style.color = 'var(--text-secondary)';

    const valid = await this.onValidateApiKey(key);

    if (valid) {
      statusEl.textContent = 'Valid API key';
      statusEl.style.color = 'var(--success)';
    } else {
      statusEl.textContent = 'Invalid API key';
      statusEl.style.color = 'var(--danger)';
    }
  }

  async clearCredential(kind) {
    const result = await this.onClearCredential(kind);
    if (result?.success === false) {
      showToast(result.error || 'Could not remove the key', 'error');
      return;
    }
    this.credentials = {
      ...this.credentials,
      [kind === 'groq' ? 'hasGroqKey' : 'hasGeminiKey']: false
    };
    this.render();
  }

  async saveSettings() {
    const settings = {
      defaultModel: this.container.querySelector('#defaultModel').value,
      language: this.container.querySelector('#defaultLanguage').value,
      translateLanguage: this.container.querySelector('#translateLanguage').value,
      autoScanOnOpen: this.container.querySelector('#autoScan').checked,
      showBadges: this.container.querySelector('#showBadges').checked,
      maxAgentSteps: parseInt(this.container.querySelector('#maxSteps').value, 10) || 20,
      theme: this.container.querySelector('#theme').value
    };

    const geminiApiKey = this.container.querySelector('#geminiKey').value.trim();
    const groqApiKey = this.container.querySelector('#groqKey').value.trim();
    if (geminiApiKey) settings.geminiApiKey = geminiApiKey;
    if (groqApiKey) settings.groqApiKey = groqApiKey;

    const result = await this.onSaveSettings(settings);
    if (result?.success === false) {
      showToast(result.error || 'Settings could not be saved', 'error');
      return;
    }

    this.settings = { ...this.settings, ...settings };
    if (geminiApiKey) this.credentials.hasGeminiKey = true;
    if (groqApiKey) this.credentials.hasGroqKey = true;
    this.render();
  }

  async addBlockedSite() {
    const input = this.container.querySelector('#blockedSiteInput');
    const site = String(input.value || '').trim().toLowerCase();

    if (!site) return;

    const normalized = site.replace(/^https?:\/\//, '').split('/')[0];
    if (!normalized) return;

    const sites = [...new Set([...this.blockedSites, normalized])];
    const result = await this.onSaveBlockedSites(sites);
    if (result?.success === false) {
      showToast(result.error || 'Could not save the blocked site', 'error');
      return;
    }

    this.blockedSites = result.sites || sites;
    input.value = '';
    this.renderBlockedSites();
  }

  async removeBlockedSite(site) {
    const sites = this.blockedSites.filter(entry => entry !== site);
    const result = await this.onSaveBlockedSites(sites);
    this.blockedSites = result?.sites || sites;
    this.renderBlockedSites();
  }

  renderBlockedSites() {
    const listEl = this.container.querySelector('#blockedSitesList');
    if (!listEl) return;

    if (!this.blockedSites.length) {
      listEl.innerHTML = '<p class="text-sm text-muted">No sites blocked by you yet.</p>';
      return;
    }

    listEl.innerHTML = this.blockedSites.map(site => `
      <div class="blocked-site-item">
        <span>${escapeHtml(site)}</span>
        <button class="btn btn-ghost btn-sm remove-blocked-site" data-site="${escapeHtml(site)}" type="button">Remove</button>
      </div>
    `).join('');

    listEl.querySelectorAll('.remove-blocked-site').forEach(button => {
      button.addEventListener('click', () => this.removeBlockedSite(button.dataset.site));
    });
  }

  async clearAllData() {
    if (!confirm('This will delete ALL local data including API keys, profile, skills, and logs. Are you sure?')) return;
    if (!confirm('This action cannot be undone. Continue?')) return;

    await chrome.runtime.sendMessage({ type: 'CLEAR_ALL_DATA' });
    location.reload();
  }
}
