import { DEFAULT_PREFERENCES, DEFAULT_PROFILE } from '../../shared/constants.js';
import { showToast } from '../utils/toast.js';

export class SettingsPanel {
  constructor({ container, language, settings, profile, onSaveSettings, onSaveProfile }) {
    this.container = container;
    this.language = language;
    this.settings = { ...DEFAULT_PREFERENCES, ...settings };
    this.profile = { ...DEFAULT_PROFILE, ...profile };
    this.onSaveSettings = onSaveSettings;
    this.onSaveProfile = onSaveProfile;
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
          <h3 class="card-title">AI Provider</h3>
          <p class="text-muted text-sm mb-12">Sahayak uses <a href="https://puter.com" target="_blank" rel="noopener">Puter.js</a> for free AI access. No API keys needed!</p>
          <p class="text-sm mb-8">Make sure you're signed in to Puter in this browser for AI features to work.</p>
          <button id="checkPuterAuth" class="btn btn-secondary btn-sm">Check Puter Status</button>
          <p id="puterStatus" class="text-sm mt-4"></p>
        </section>
        
        <section class="settings-section card mt-16">
          <h3 class="card-title">Preferences</h3>
          
          <div class="form-group">
            <label class="label">Default Language</label>
            <select id="defaultLanguage" class="input">
              <option value="english" ${this.settings.language === 'english' ? 'selected' : ''}>English</option>
              <option value="hinglish" ${this.settings.language === 'hinglish' ? 'selected' : ''}>Hinglish</option>
            </select>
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
          <button id="saveSettingsBtn" class="btn btn-primary">Save Settings</button>
          <button id="saveProfileBtn" class="btn btn-secondary">Save Profile</button>
        </div>
        
        <div class="divider mt-16"></div>
        
        <section class="settings-section card">
          <h3 class="card-title">Danger Zone</h3>
          <button id="clearDataBtn" class="btn btn-danger">Clear All Local Data</button>
          <p class="text-sm text-muted mt-4">This will remove profile, skills, and action logs.</p>
        </section>
      </div>
    `;

    this.setupEventListeners();
  }

  setupEventListeners() {
    const checkPuter = this.container.querySelector('#checkPuterAuth');
    const saveSettings = this.container.querySelector('#saveSettingsBtn');
    const saveProfile = this.container.querySelector('#saveProfileBtn');
    const clearData = this.container.querySelector('#clearDataBtn');

    checkPuter.addEventListener('click', () => this.checkPuterStatus());
    saveSettings.addEventListener('click', () => this.saveSettings());
    saveProfile.addEventListener('click', () => this.saveProfile());
    clearData.addEventListener('click', () => this.clearAllData());
  }

  async checkPuterStatus() {
    const statusEl = this.container.querySelector('#puterStatus');
    try {
      if (typeof puter !== 'undefined') {
        const user = await puter.auth.getUser();
        if (user) {
          statusEl.textContent = `✓ Signed in as ${user.username || user.email || 'user'}`;
          statusEl.style.color = 'var(--success)';
        } else {
          statusEl.textContent = '✗ Not signed in to Puter. Click "Sign in" on puter.com';
          statusEl.style.color = 'var(--danger)';
        }
      } else {
        statusEl.textContent = '✗ Puter.js not loaded';
        statusEl.style.color = 'var(--danger)';
      }
    } catch (error) {
      statusEl.textContent = `✗ Error: ${error.message}`;
      statusEl.style.color = 'var(--danger)';
    }
  }

  async saveSettings() {
    const settings = {
      language: this.container.querySelector('#defaultLanguage').value,
      autoScanOnOpen: this.container.querySelector('#autoScan').checked,
      showBadges: this.container.querySelector('#showBadges').checked,
      maxAgentSteps: parseInt(this.container.querySelector('#maxSteps').value) || 20,
      theme: this.container.querySelector('#theme').value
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
    if (!confirm('This will delete ALL local data including profile, skills, and logs. Are you sure?')) return;
    if (!confirm('This action cannot be undone. Continue?')) return;

    await chrome.runtime.sendMessage({ type: 'CLEAR_ALL_DATA' });
    location.reload();
  }
}