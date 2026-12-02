import { escapeHtml } from '../utils/escape.js';
import { DEFAULT_PROFILE } from '../../shared/constants.js';

const TONES = [
  { id: 'professional', label: 'Professional' },
  { id: 'casual', label: 'Casual' },
  { id: 'concise', label: 'Concise' }
];

const LANGUAGES = [
  { id: 'english', label: 'English' },
  { id: 'hinglish', label: 'Hinglish' }
];

export class ProfileEditor {
  constructor({ container, language, profile, onSaveProfile, onFillForm }) {
    this.container = container;
    this.language = language;
    this.profile = { ...DEFAULT_PROFILE, ...profile };
    this.onSaveProfile = onSaveProfile;
    this.onFillForm = onFillForm;
    this.render();
  }

  updateLanguage(language) {
    this.language = language;
    this.render();
  }

  render() {
    this.container.innerHTML = `
      <div class="profile-editor">
        <div class="form-group">
          <label class="label" for="profileName">Full name</label>
          <input type="text" id="profileName" class="input" value="${escapeHtml(this.profile.name || '')}" placeholder="Your name">
        </div>

        <div class="form-group mt-12">
          <label class="label" for="profileEmail">Email</label>
          <input type="text" id="profileEmail" class="input" value="${escapeHtml(this.profile.email || '')}" placeholder="you@example.com">
        </div>

        <div class="form-group mt-12">
          <label class="label" for="profilePhone">Phone</label>
          <input type="text" id="profilePhone" class="input" value="${escapeHtml(this.profile.phone || '')}" placeholder="+91 98765 43210">
        </div>

        <div class="form-group mt-12">
          <label class="label" for="profileCollege">College / Organization</label>
          <input type="text" id="profileCollege" class="input" value="${escapeHtml(this.profile.college || '')}" placeholder="College or organization">
        </div>

        <div class="form-group mt-12">
          <label class="label" for="profileLocation">Location</label>
          <input type="text" id="profileLocation" class="input" value="${escapeHtml(this.profile.location || '')}" placeholder="City, Country">
        </div>

        <div class="form-group mt-12">
          <label class="label" for="profileSkills">Skills (comma separated)</label>
          <input type="text" id="profileSkills" class="input" value="${escapeHtml((this.profile.skills || []).join(', '))}" placeholder="JavaScript, React, Python">
        </div>

        <div class="form-group mt-12">
          <label class="label" for="profileLinks">Links (one per line: Label | URL)</label>
          <textarea id="profileLinks" class="input textarea" rows="3" placeholder="GitHub | https://github.com/username">${escapeHtml((this.profile.links || []).map(link => `${link.label} | ${link.url}`).join('\n'))}</textarea>
        </div>

        <div class="form-group mt-12">
          <label class="label" for="profileLanguage">Preferred language</label>
          <select id="profileLanguage" class="input">
            ${LANGUAGES.map(item => `
              <option value="${item.id}" ${this.profile.preferredLanguage === item.id ? 'selected' : ''}>${item.label}</option>
            `).join('')}
          </select>
        </div>

        <div class="form-group mt-12">
          <label class="label" for="profileTone">Preferred tone</label>
          <select id="profileTone" class="input">
            ${TONES.map(item => `
              <option value="${item.id}" ${this.profile.preferredTone === item.id ? 'selected' : ''}>${item.label}</option>
            `).join('')}
          </select>
        </div>

        <p id="profileStatus" class="text-sm text-muted mt-8" role="status"></p>

        <div class="form-actions mt-12">
          <button id="saveProfileBtn" class="btn btn-primary">Save Profile</button>
          <button id="fillFormBtn" class="btn btn-secondary">Fill form with profile</button>
        </div>

        <p class="text-sm text-muted mt-8">
          Profile data stays in this browser. It is only sent to the AI provider when you use it for a reply, a skill, or the agent.
        </p>
      </div>
    `;

    this.setupEventListeners();
  }

  setupEventListeners() {
    this.container.querySelector('#saveProfileBtn').addEventListener('click', () => this.save());
    this.container.querySelector('#fillFormBtn').addEventListener('click', () => this.fillForm());
  }

  collect() {
    const value = (id) => {
      const el = this.container.querySelector(`#${id}`);
      return el ? String(el.value || '').trim() : '';
    };

    const linksText = value('profileLinks');
    const links = linksText
      ? linksText
          .split('\n')
          .map(line => {
            const [label, url] = line.split('|').map(part => part.trim());
            return { label, url };
          })
          .filter(link => link.label && link.url)
      : [];

    return {
      name: value('profileName'),
      email: value('profileEmail'),
      phone: value('profilePhone'),
      college: value('profileCollege'),
      location: value('profileLocation'),
      skills: value('profileSkills').split(',').map(skill => skill.trim()).filter(Boolean),
      links,
      preferredLanguage: value('profileLanguage') || 'english',
      preferredTone: value('profileTone') || 'professional'
    };
  }

  async save() {
    const statusEl = this.container.querySelector('#profileStatus');
    const profile = this.collect();

    const invalidLink = profile.links.find(link => !/^https?:\/\/.+/i.test(link.url));
    if (invalidLink) {
      statusEl.textContent = `Link "${invalidLink.label}" needs a full http(s) URL`;
      return;
    }

    const result = await this.onSaveProfile(profile);
    if (result?.success === false) {
      statusEl.textContent = result.error || 'Profile could not be saved';
      return;
    }

    this.profile = profile;
    statusEl.textContent = 'Profile saved';
  }

  async fillForm() {
    const statusEl = this.container.querySelector('#profileStatus');
    const profile = this.collect();

    if (!profile.name && !profile.email && !profile.phone) {
      statusEl.textContent = 'Add at least a name, email or phone before filling a form';
      return;
    }

    statusEl.textContent = 'Filling matching fields on the current page...';
    const result = await this.onFillForm(profile);
    const filled = result?.filled?.length || 0;

    if (result?.error) {
      statusEl.textContent = result.error;
      return;
    }
    statusEl.textContent = `Filled ${filled} field${filled === 1 ? '' : 's'} on this page`;
  }
}
