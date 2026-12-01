import { SkillCategory } from '../../shared/types.js';

export class SkillsManager {
  constructor({ container, language, onRunSkill }) {
    this.container = container;
    this.language = language;
    this.onRunSkill = onRunSkill;
    this.skills = [];
    this.editingId = null;
    this.render();
    this.loadSkills();
  }

  updateLanguage(language) {
    this.language = language;
    this.render();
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

    const skill = {
      id: this.editingId || crypto.randomUUID(),
      name,
      description,
      category,
      prompt,
      createdAt: this.editingId ? this.skills.find(s => s.id === this.editingId)?.createdAt || Date.now() : Date.now(),
      updatedAt: Date.now()
    };

    if (this.editingId) {
      await chrome.runtime.sendMessage({ type: 'UPDATE_SKILL', skill });
    } else {
      await chrome.runtime.sendMessage({ type: 'SAVE_SKILL', skill });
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
    const blob = new Blob([JSON.stringify(this.skills, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sahayak-skills-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  importSkills(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const skills = JSON.parse(e.target.result);
        if (Array.isArray(skills)) {
          for (const skill of skills) {
            await chrome.runtime.sendMessage({ type: 'SAVE_SKILL', skill: { ...skill, id: crypto.randomUUID() } });
          }
          await this.loadSkills();
          alert('Skills imported successfully');
        }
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

    const categoryLabels = {
      explain: 'Explain',
      translate: 'Translate',
      draft: 'Draft Reply',
      summarize: 'Summarize',
      custom: 'Custom'
    };

    listEl.innerHTML = this.skills.map(skill => `
      <div class="skill-item card">
        <div class="skill-header">
          <div>
            <h4 class="skill-name">${this.escapeHtml(skill.name)}</h4>
            <p class="skill-description">${this.escapeHtml(skill.description)}</p>
          </div>
          <span class="badge badge-info">${categoryLabels[skill.category] || skill.category}</span>
        </div>
        <div class="skill-prompt">${this.escapeHtml(skill.prompt.slice(0, 100))}...</div>
        <div class="skill-actions">
          <button class="btn btn-ghost btn-sm run-skill" data-id="${skill.id}">Run</button>
          <button class="btn btn-ghost btn-sm edit-skill" data-id="${skill.id}">Edit</button>
          <button class="btn btn-ghost btn-sm delete-skill" data-id="${skill.id}">Delete</button>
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
    return text
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>');
  }
}