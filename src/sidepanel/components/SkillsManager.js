import { escapeHtml } from '../utils/escape.js';
import { SkillCategory } from '../../shared/types.js';

const CATEGORY_LABELS = {
  [SkillCategory.EXPLAIN]: 'Explain',
  [SkillCategory.TRANSLATE]: 'Translate',
  [SkillCategory.DRAFT]: 'Draft Reply',
  [SkillCategory.SUMMARIZE]: 'Summarize',
  [SkillCategory.CUSTOM]: 'Custom'
};

export class SkillsManager {
  constructor({ container, language, onRunSkill }) {
    this.container = container;
    this.language = language;
    this.onRunSkill = onRunSkill;
    this.skills = [];
    this.editingId = null;
    this.formOpen = false;
    this.render();
    this.loadSkills();
  }

  updateLanguage(language) {
    this.language = language;
    const state = this.captureFormState();
    this.render();
    this.restoreFormState(state);
  }

  captureFormState() {
    if (!this.formOpen) return null;

    const value = (id) => this.container.querySelector(`#${id}`)?.value ?? '';
    return {
      formOpen: true,
      editingId: this.editingId,
      name: value('skillName'),
      description: value('skillDescription'),
      category: value('skillCategory'),
      prompt: value('skillPrompt')
    };
  }

  restoreFormState(state) {
    if (!state?.formOpen) return;

    this.formOpen = true;
    this.editingId = state.editingId;
    const form = this.container.querySelector('#skillForm');
    if (form) form.style.display = 'block';

    const title = this.container.querySelector('#formTitle');
    if (title) title.textContent = state.editingId ? 'Edit Skill' : 'New Skill';

    const set = (id, value) => {
      const el = this.container.querySelector(`#${id}`);
      if (el && value !== undefined) el.value = value;
    };

    set('skillName', state.name);
    set('skillDescription', state.description);
    set('skillCategory', state.category);
    set('skillPrompt', state.prompt);
  }

  async loadSkills() {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: 'GET_SKILLS' }, (response) => {
        if (response?.skills) {
          this.skills = response.skills;
          this.renderSkills();
        }
        resolve();
      });
    });
  }

  render() {
    this.container.innerHTML = `
      <div class="skills-manager">
        <div class="skills-header">
          <h3 class="card-title">One-Click Skills</h3>
          <button id="addSkillBtn" class="btn btn-primary btn-sm">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="12" y1="5" x2="12" y2="19"/>
              <line x1="5" y1="12" x2="19" y2="12"/>
            </svg>
            New Skill
          </button>
        </div>
        
        <div id="skillForm" class="skill-form" style="display: none;">
          <div class="card">
            <h4 id="formTitle">${this.editingId ? 'Edit Skill' : 'New Skill'}</h4>
            <div class="form-group mt-12">
              <label class="label">Name</label>
              <input type="text" id="skillName" class="input" placeholder="e.g., Explain in Hinglish">
            </div>
            <div class="form-group mt-12">
              <label class="label">Description</label>
              <input type="text" id="skillDescription" class="input" placeholder="What does this skill do?">
            </div>
            <div class="form-group mt-12">
              <label class="label">Category</label>
              <select id="skillCategory" class="input">
                <option value="explain">Explain</option>
                <option value="translate">Translate</option>
                <option value="draft">Draft Reply</option>
                <option value="summarize">Summarize</option>
                <option value="custom">Custom</option>
              </select>
            </div>
            <div class="form-group mt-12">
              <label class="label">Prompt Template</label>
              <textarea id="skillPrompt" class="input textarea" rows="4" placeholder="Use {{pageContext}} and {{selection}} as placeholders"></textarea>
              <p class="text-muted text-sm mt-4">Available: {{pageContext}}, {{selection}}, {{profile}}</p>
            </div>
            <div class="form-actions mt-12">
              <button id="saveSkillBtn" class="btn btn-primary">Save</button>
              <button id="cancelSkillBtn" class="btn btn-secondary">Cancel</button>
            </div>
          </div>
        </div>
        
        <div class="divider"></div>
        
        <div id="skillsList" class="skills-list"></div>
        
        <div class="divider"></div>
        
        <div class="skills-import-export">
          <button id="exportSkillsBtn" class="btn btn-secondary btn-sm">Export Skills</button>
          <label class="btn btn-secondary btn-sm" style="cursor: pointer;">
            Import Skills
            <input type="file" id="importSkillsInput" accept=".json" style="display: none;">
          </label>
        </div>
      </div>
    `;

    this.setupEventListeners();
  }

  setupEventListeners() {
    const addBtn = this.container.querySelector('#addSkillBtn');
    const saveBtn = this.container.querySelector('#saveSkillBtn');
    const cancelBtn = this.container.querySelector('#cancelSkillBtn');
    const exportBtn = this.container.querySelector('#exportSkillsBtn');
    const importInput = this.container.querySelector('#importSkillsInput');

    addBtn.addEventListener('click', () => this.showForm());
    cancelBtn.addEventListener('click', () => this.hideForm());
    saveBtn.addEventListener('click', () => this.saveSkill());
    exportBtn.addEventListener('click', () => this.exportSkills());
    importInput.addEventListener('change', (e) => this.importSkills(e.target.files[0]));
  }

  showForm(skill = null) {
    this.editingId = skill?.id || null;
    this.formOpen = true;
    const form = this.container.querySelector('#skillForm');
    const title = this.container.querySelector('#formTitle');
    title.textContent = skill ? 'Edit Skill' : 'New Skill';
    
    if (skill) {
      this.container.querySelector('#skillName').value = skill.name;
      this.container.querySelector('#skillDescription').value = skill.description;
      this.container.querySelector('#skillCategory').value = skill.category;
      this.container.querySelector('#skillPrompt').value = skill.prompt;
    } else {
      this.container.querySelector('#skillName').value = '';
      this.container.querySelector('#skillDescription').value = '';
      this.container.querySelector('#skillCategory').value = 'custom';
      this.container.querySelector('#skillPrompt').value = '';
    }
    
    form.style.display = 'block';
  }

  hideForm() {
    this.editingId = null;
    this.formOpen = false;
    this.container.querySelector('#skillForm').style.display = 'none';
  }

  async saveSkill() {
    const name = this.container.querySelector('#skillName').value.trim();
    const description = this.container.querySelector('#skillDescription').value.trim();
    const category = this.container.querySelector('#skillCategory').value;
    const prompt = this.container.querySelector('#skillPrompt').value.trim();

    if (!name || !prompt) {
      alert('Name and prompt are required');
      return;
    }

    const existing = this.skills.find(skill => skill.id === this.editingId);
    const skill = {
      id: this.editingId || crypto.randomUUID(),
      name,
      description,
      category,
      prompt,
      createdAt: existing?.createdAt || Date.now(),
      updatedAt: Date.now()
    };

    const response = this.editingId
      ? await chrome.runtime.sendMessage({ type: 'UPDATE_SKILL', skill })
      : await chrome.runtime.sendMessage({ type: 'SAVE_SKILL', skill });

    if (response?.success === false) {
      alert(response.error || 'The skill could not be saved');
      return;
    }

    this.hideForm();
    await this.loadSkills();
  }

  async deleteSkill(id) {
    if (!confirm('Delete this skill?')) return;
    await chrome.runtime.sendMessage({ type: 'DELETE_SKILL', id });
    await this.loadSkills();
  }

  async runSkill(skill) {
    this.onRunSkill(skill);
  }

  exportSkills() {
    const payload = this.skills.map(skill => ({
      id: skill.id,
      name: skill.name,
      description: skill.description,
      category: skill.category,
      prompt: skill.prompt,
      createdAt: skill.createdAt,
      updatedAt: skill.updatedAt
    }));

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sahayak-skills-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  importSkills(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
      let imported = 0;
      let skipped = 0;

      try {
        const parsed = JSON.parse(String(e.target.result));
        const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.skills) ? parsed.skills : null;

        if (!list) {
          alert('That file does not contain a skill list');
          return;
        }

        for (const entry of list) {
          if (!entry?.name || !entry?.prompt) {
            skipped += 1;
            continue;
          }

          const response = await chrome.runtime.sendMessage({
            type: 'SAVE_SKILL',
            skill: {
              id: crypto.randomUUID(),
              name: String(entry.name).slice(0, 100),
              description: String(entry.description || '').slice(0, 500),
              category: entry.category || 'custom',
              prompt: String(entry.prompt),
              createdAt: Date.now(),
              updatedAt: Date.now()
            }
          });

          if (response?.success === false) skipped += 1;
          else imported += 1;
        }

        await this.loadSkills();
        alert(`Imported ${imported} skill${imported === 1 ? '' : 's'}${skipped ? `, skipped ${skipped}` : ''}`);
      } catch {
        alert('Invalid JSON file');
      }
    };
    reader.readAsText(file);
    this.container.querySelector('#importSkillsInput').value = '';
  }

  renderSkills() {
    const listEl = this.container.querySelector('#skillsList');
    
    if (this.skills.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
          </svg>
          <p>No skills yet. Click "New Skill" to create one.</p>
        </div>
      `;
      return;
    }

    const categoryLabels = CATEGORY_LABELS;

    listEl.innerHTML = this.skills.map(skill => `
      <div class="skill-item card">
        <div class="skill-header">
          <div>
            <h4 class="skill-name">${this.escapeHtml(skill.name)}</h4>
            <p class="skill-description">${this.escapeHtml(skill.description)}</p>
          </div>
          <span class="badge badge-info">${this.escapeHtml(categoryLabels[skill.category] || skill.category)}</span>
        </div>
        ${skill.builtIn ? '<div class="skill-prompt"><span class="badge badge-info">Built-in</span></div>' : ''}
        <div class="skill-prompt">${this.escapeHtml(String(skill.prompt || '').slice(0, 100))}...</div>
        <div class="skill-actions">
          <button class="btn btn-ghost btn-sm run-skill" data-id="${this.escapeHtml(skill.id)}">Run</button>
          <button class="btn btn-ghost btn-sm edit-skill" data-id="${this.escapeHtml(skill.id)}">Edit</button>
          <button class="btn btn-ghost btn-sm delete-skill" data-id="${this.escapeHtml(skill.id)}">Delete</button>
        </div>
      </div>
    `).join('');

    listEl.querySelectorAll('.run-skill').forEach(btn => {
      btn.addEventListener('click', () => {
        const skill = this.skills.find(s => s.id === btn.dataset.id);
        if (skill) this.runSkill(skill);
      });
    });

    listEl.querySelectorAll('.edit-skill').forEach(btn => {
      btn.addEventListener('click', () => {
        const skill = this.skills.find(s => s.id === btn.dataset.id);
        if (skill) this.showForm(skill);
      });
    });

    listEl.querySelectorAll('.delete-skill').forEach(btn => {
      btn.addEventListener('click', () => this.deleteSkill(btn.dataset.id));
    });
  }

  escapeHtml(text) {
    return escapeHtml(text);
  }
}