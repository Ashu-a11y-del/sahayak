import { DEFAULT_PREFERENCES, DEFAULT_PROFILE, TRANSLATION_LANGUAGES } from '../../shared/constants.js';
import { showToast } from '../utils/toast.js';

export class SettingsPanel {
  constructor({ container, language, settings, profile, onSaveSettings, onSaveProfile, onValidateApiKey }) {
    this.container = container;
    this.language = language;
    this.settings = { ...DEFAULT_PREFERENCES, ...settings };
    this.profile = { ...DEFAULT_PROFILE, ...profile };
    this.onSaveSettings = onSaveSettings;
    this.onSaveProfile = onSaveProfile;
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
          <p class="text-muted text-sm mb-12">Your keys are stored locally and never sent to our servers.</p>
          
          <div class="form-group">
            <label class="label">Gemini API Key <span class="text-sm text-muted">(required)</span></label>
            <div class="input-wrapper">
              <input type="password" id="geminiKey" class="input" placeholder="Enter your Gemini API key" value="${this.settings.geminiApiKey || ''}">
              <button id="toggleGeminiKey" class="btn btn-ghost btn-sm" type="button">Show</button>
            </div>
            <button id="validateGeminiKey" class="btn btn-secondary btn-sm mt-8">Validate Key</button>
            <p id="geminiKeyStatus" class="text-sm mt-4"></p>
          </div>
          
          <div class="form-group mt-16">
            <label class="label">Groq API Key <span class="text-sm text-muted">(optional, fallback)</span></label>
            <div class="input-wrapper">
              <input type="password" id="groqKey" class="input" placeholder="Enter your Groq API key" value="${this.settings.groqApiKey || ''}">
              <button id="toggleGroqKey" class="btn btn-ghost btn-sm" type="button">Show</button>
            </div>
          </div>
        </section>
        
        <section class="settings-section card mt-16">
          <h3 class="card-title">Preferences</h3>
          
          <div class="form-group">
            <label class="label">Default Model</label>
            <select id="defaultModel" class="input">
              <option value="gemini-flash-lite" ${this.settings.defaultModel === 'gemini-flash-lite' ? 'selected' : ''}>Gemini Flash-Lite (fast, free)</option>
              <option value="gemini-flash" ${this.settings.defaultModel === 'gemini-flash' ? 'selected' : ''}>Gemini Flash (better reasoning)</option>
              <option value="groq" ${this.settings.defaultModel === 'groq' ? 'selected' : ''}>Groq (text only, fallback)</option>
            </select>
          </div>
          
          <div class="form-group mt-12">
            <label class="label">Default Language</label>
            <select id="defaultLanguage" class="input">
              <option value="english" ${this.settings.language === 'english' ? 'selected' : ''}>English</option>
              <option value="hinglish" ${this.settings.language === 'hinglish' ? 'selected' : ''}>Hinglish</option>
            </select>
          </div>
          
          <div class="form-group mt-12">
            <label class="label">Translate Language</label>
            <select id="translateLanguage" class="input">
              ${TRANSLATION_LANGUAGES.map(language => `
                <option value="${language.id}" ${this.settings.translateLanguage === language.id ? 'selected' : ''}>${language.label}</option>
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
            <label class="label">Max Agent Steps</label>
            <input type="number" id="maxSteps" class="input" value="${this.settings.maxAgentSteps || 20}" min="5" max="100" style="width: 100px;">
          </div>
          
          <div class="form-group mt-12">
            <label class="label">Theme</label>
            <select id="theme" class="input">
              <option value="system" ${this.settings.theme === 'system' ? 'selected' : ''}>System</option>
              <option value="light" ${this.settings.theme === 'light' ? 'selected' : ''}>Light</option>
              <option value="dark" ${this.settings.theme === 'dark' ? 'selected' : ''}>Dark</option>
            </select>
          </div>
        </section>
        
        <section class="settings-section card mt-16">
          <h3 class="card-title">User Profile</h3>
          <p class="text-muted text-sm mb-12">Used for form filling and personalized replies.</p>
          
          <div class="form-group">
            <label class="label">Name</label>
            <input type="text" id="profileName" class="input" value="${this.profile.name || ''}" placeholder="Your name">
          </div>
          
          <div class="form-group mt-12">
            <label class="label">College / Organization</label>
            <input type="text" id="profileCollege" class="input" value="${this.profile.college || ''}" placeholder="College or organization">
          </div>
          
          <div class="form-group mt-12">
            <label class="label">Skills (comma separated)</label>
            <input type="text" id="profileSkills" class="input" value="${(this.profile.skills || []).join(', ')}" placeholder="JavaScript, React, Python...">
          </div>
          
          <div class="form-group mt-12">
            <label class="label">Links (one per line: Label | URL)</label>
            <textarea id="profileLinks" class="input textarea" rows="3" placeholder="GitHub | https://github.com/username&#10;LinkedIn | https://linkedin.com/in/username">${(this.profile.links || []).map(l => `${l.label} | ${l.url}`).join('\n')}</textarea>
          </div>
          
          <div class="form-group mt-12">
            <label class="label">Preferred Tone</label>
            <select id="profileTone" class="input">
              <option value="professional" ${this.profile.preferredTone === 'professional' ? 'selected' : ''}>Professional</option>
              <option value="casual" ${this.profile.preferredTone === 'casual' ? 'selected' : ''}>Casual</option>
              <option value="concise" ${this.profile.preferredTone === 'concise' ? 'selected' : ''}>Concise</option>
            </select>
          </div>
        </section>
        
        <div class="settings-actions mt-16">
          <button id="saveSettingsBtn" class="btn btn-primary">Save All Settings</button>
          <button id="saveProfileBtn" class="btn btn-secondary">Save Profile</button>
        </div>
        
        <div class="divider mt-16"></div>
        
        <section class="settings-section card">
          <h3 class="card-title">Danger Zone</h3>
          <button id="clearDataBtn" class="btn btn-danger">Clear All Local Data</button>
          <p class="text-sm text-muted mt-4">This will remove API keys, profile, skills, and action logs.</p>
        </section>
      </div>
    `;

    this.setupEventListeners();
  }

  setupEventListeners() {
    const toggleGemini = this.container.querySelector('#toggleGeminiKey');
    const toggleGroq = this.container.querySelector('#toggleGroqKey');
    const validateGemini = this.container.querySelector('#validateGeminiKey');
    const saveSettings = this.container.querySelector('#saveSettingsBtn');
    const saveProfile = this.container.querySelector('#saveProfileBtn');
    const clearData = this.container.querySelector('#clearDataBtn');

    toggleGemini.addEventListener('click', () => this.togglePassword('geminiKey', toggleGemini));
    toggleGroq.addEventListener('click', () => this.togglePassword('groqKey', toggleGroq));
    validateGemini.addEventListener('click', () => this.validateGemini());
    saveSettings.addEventListener('click', () => this.saveSettings());
    saveProfile.addEventListener('click', () => this.saveProfile());
    clearData.addEventListener('click', () => this.clearAllData());
  }

  togglePassword(inputId, button) {
    const input = this.container.querySelector(`#${inputId}`);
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
      statusEl.textContent = 'Please enter a key first';
      statusEl.style.color = 'var(--warning)';
      return;
    }

    statusEl.textContent = 'Validating...';
    statusEl.style.color = 'var(--text-secondary)';

    const valid = await this.onValidateApiKey(key);
    
    if (valid) {
      statusEl.textContent = '✓ Valid API key';
      statusEl.style.color = 'var(--success)';
    } else {
      statusEl.textContent = '✗ Invalid API key';
      statusEl.style.color = 'var(--danger)';
    }
  }

  async saveSettings() {
    const settings = {
      defaultModel: this.container.querySelector('#defaultModel').value,
      language: this.container.querySelector('#defaultLanguage').value,
      translateLanguage: this.container.querySelector('#translateLanguage').value,
      autoScanOnOpen: this.container.querySelector('#autoScan').checked,
      showBadges: this.container.querySelector('#showBadges').checked,
      maxAgentSteps: parseInt(this.container.querySelector('#maxSteps').value) || 20,
      theme: this.container.querySelector('#theme').value,
      geminiApiKey: this.container.querySelector('#geminiKey').value,
      groqApiKey: this.container.querySelector('#groqKey').value
    };

    await this.onSaveSettings(settings);
    this.settings = settings;
    showToast('Settings saved', 'success');
  }

  async saveProfile() {
    const linksText = this.container.querySelector('#profileLinks').value.trim();
    const links = linksText ? linksText.split('\n').map(line => {
      const [label, url] = line.split('|').map(s => s.trim());
      return { label, url };
    }).filter(l => l.label && l.url) : [];

    const profile = {
      name: this.container.querySelector('#profileName').value.trim(),
      college: this.container.querySelector('#profileCollege').value.trim(),
      skills: this.container.querySelector('#profileSkills').value.split(',').map(s => s.trim()).filter(Boolean),
      links,
      preferredTone: this.container.querySelector('#profileTone').value
    };

    await this.onSaveProfile(profile);
    this.profile = profile;
    showToast('Profile saved', 'success');
  }

  async clearAllData() {
    if (!confirm('This will delete ALL local data including API keys, profile, skills, and logs. Are you sure?')) return;
    if (!confirm('This action cannot be undone. Continue?')) return;

    await chrome.runtime.sendMessage({ type: 'CLEAR_ALL_DATA' });
    location.reload();
  }
}