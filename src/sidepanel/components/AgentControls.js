import { renderMarkdown } from '../utils/markdown-renderer.js';
import { UserDecision, ActionType } from '../../shared/types.js';

export class AgentControls {
  constructor({ container, language, onStartTask, onApprove, onSkip, onStop, onDryRunToggle }) {
    this.container = container;
    this.language = language;
    this.onStartTask = onStartTask;
    this.onApprove = onApprove;
    this.onSkip = onSkip;
    this.onStop = onStop;
    this.onDryRunToggle = onDryRunToggle;
    this.state = 'idle';
    this.dryRun = false;
    this.logEntries = [];
    this.render();
  }

  updateLanguage(language) {
    this.language = language;
    this.render();
  }

  render() {
    this.container.innerHTML = `
      <div class="agent-controls">
        <div class="agent-header">
          <h3 class="card-title">Browser Agent</h3>
          <label class="dry-run-toggle">
            <input type="checkbox" id="dryRunToggle" ${this.dryRun ? 'checked' : ''}>
            <span>Dry Run</span>
          </label>
        </div>
        
        <div id="taskInputArea" class="agent-section">
          <label class="label">Task Instruction</label>
          <textarea id="taskInput" class="input textarea" rows="3" placeholder="e.g., Fill out the internship application form with my profile info"></textarea>
          <button id="startTaskBtn" class="btn btn-primary mt-8" ${this.state !== 'idle' ? 'disabled' : ''}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polygon points="5 3 19 12 5 21 5 3"/>
            </svg>
            Start Task
          </button>
        </div>
        
        <div id="proposalArea" class="agent-section" style="display: none;">
          <div class="card">
            <div class="card-header">
              <h4 class="card-title">Proposed Action</h4>
              <span id="stepCounter" class="badge badge-info">Step 1</span>
            </div>
            <div id="proposalContent"></div>
            <div class="agent-actions mt-12">
              <button id="approveBtn" class="btn btn-primary">Approve</button>
              <button id="skipBtn" class="btn btn-secondary">Skip</button>
              <button id="stopBtn" class="btn btn-danger">Stop</button>
            </div>
          </div>
        </div>
        
        <div id="statusArea" class="agent-section" style="display: none;">
          <div class="card">
            <div id="statusContent"></div>
          </div>
        </div>
        
        <div id="logArea" class="agent-section">
          <div class="card-header">
            <h4 class="card-title">Action Log</h4>
            <button id="clearLogBtn" class="btn btn-ghost btn-sm">Clear</button>
          </div>
          <div id="logEntries" class="log-entries"></div>
        </div>
      </div>
    `;

    this.setupEventListeners();
    this.updateUI();
  }

  setupEventListeners() {
    const startBtn = this.container.querySelector('#startTaskBtn');
    const approveBtn = this.container.querySelector('#approveBtn');
    const skipBtn = this.container.querySelector('#skipBtn');
    const stopBtn = this.container.querySelector('#stopBtn');
    const dryRunToggle = this.container.querySelector('#dryRunToggle');
    const clearLogBtn = this.container.querySelector('#clearLogBtn');

    startBtn.addEventListener('click', () => {
      const taskInput = this.container.querySelector('#taskInput');
      const instruction = taskInput.value.trim();
      if (instruction) {
        this.onStartTask(instruction);
      }
    });

    approveBtn.addEventListener('click', () => this.onApprove());
    skipBtn.addEventListener('click', () => this.onSkip());
    stopBtn.addEventListener('click', () => this.onStop());

    dryRunToggle.addEventListener('change', (e) => {
      this.dryRun = e.target.checked;
      this.onDryRunToggle(this.dryRun);
    });

    clearLogBtn.addEventListener('click', () => {
      this.logEntries = [];
      this.renderLog();
    });
  }

  setState(state, data = null) {
    this.state = state;
    this.updateUI();
    
    if (state === 'running') {
      this.showProposal(data);
    } else if (state === 'complete') {
      this.showStatus('complete', data);
    } else if (state === 'error') {
      this.showStatus('error', data);
    }
  }

  updateUI() {
    const taskArea = this.container.querySelector('#taskInputArea');
    const proposalArea = this.container.querySelector('#proposalArea');
    const statusArea = this.container.querySelector('#statusArea');
    const startBtn = this.container.querySelector('#startTaskBtn');

    if (this.state === 'idle') {
      taskArea.style.display = 'block';
      proposalArea.style.display = 'none';
      statusArea.style.display = 'none';
      startBtn.disabled = false;
    } else if (this.state === 'running' || this.state === 'awaiting_approval') {
      taskArea.style.display = 'none';
      proposalArea.style.display = 'block';
      statusArea.style.display = 'none';
      startBtn.disabled = true;
    } else {
      taskArea.style.display = 'none';
      proposalArea.style.display = 'none';
      statusArea.style.display = 'block';
      startBtn.disabled = false;
    }
  }

  showProposal(proposal) {
    const content = this.container.querySelector('#proposalContent');
    const stepCounter = this.container.querySelector('#stepCounter');
    
    const actionLabels = {
      click: 'Click',
      type: 'Type',
      select: 'Select',
      scroll: 'Scroll to',
      done: 'Complete'
    };

    const requiresExtraConfirm = proposal.requiresExtraConfirm ? 
      '<span class="badge badge-warning" style="margin-left: 8px;">Requires confirmation</span>' : '';

    content.innerHTML = `
      <div class="proposal-detail">
        <div class="proposal-action">
          <span class="badge badge-info">${actionLabels[proposal.action] || proposal.action}</span>
          ${requiresExtraConfirm}
        </div>
        ${proposal.targetId !== undefined ? `
          <div class="proposal-target">
            <label class="label">Target Element</label>
            <code>#${proposal.targetId}</code>
          </div>
        ` : ''}
        ${proposal.value ? `
          <div class="proposal-value">
            <label class="label">Value</label>
            <code>${this.escapeHtml(proposal.value)}</code>
          </div>
        ` : ''}
        <div class="proposal-reason">
          <label class="label">Reason</label>
          <p>${this.escapeHtml(proposal.reason)}</p>
        </div>
      </div>
    `;

    stepCounter.textContent = `Step ${this.logEntries.length + 1}`;
  }

  addLogEntry(entry) {
    this.logEntries.unshift(entry);
    this.renderLog();
  }

  renderLog() {
    const logEl = this.container.querySelector('#logEntries');
    
    if (this.logEntries.length === 0) {
      logEl.innerHTML = '<div class="empty-state" style="padding: 20px;"><p>No actions yet</p></div>';
      return;
    }

    const actionLabels = {
      click: 'Click',
      type: 'Type',
      select: 'Select',
      scroll: 'Scroll',
      done: 'Done'
    };

    const decisionLabels = {
      approve: 'Approved',
      skip: 'Skipped',
      stop: 'Stopped'
    };

    const decisionBadges = {
      approve: 'badge-success',
      skip: 'badge-warning',
      stop: 'badge-danger'
    };

    logEl.innerHTML = this.logEntries.map(entry => `
      <div class="log-entry">
        <div class="log-entry-header">
          <span class="badge ${decisionBadges[entry.decision] || 'badge-info'}">${decisionLabels[entry.decision] || entry.decision}</span>
          <span class="log-step">Step ${entry.step}</span>
          <span class="log-time">${new Date(entry.timestamp).toLocaleTimeString()}</span>
        </div>
        <div class="log-proposal">
          <span class="log-action">${actionLabels[entry.proposal.action] || entry.proposal.action}</span>
          ${entry.proposal.targetId !== undefined ? `<span class="log-target">#${entry.proposal.targetId}</span>` : ''}
          ${entry.proposal.value ? `<span class="log-value">${this.escapeHtml(entry.proposal.value)}</span>` : ''}
        </div>
        <div class="log-reason">${this.escapeHtml(entry.proposal.reason)}</div>
        ${entry.error ? `<div class="log-error">Error: ${this.escapeHtml(entry.error)}</div>` : ''}
      </div>
    `).join('');
  }

  showStatus(type, message) {
    const content = this.container.querySelector('#statusContent');
    if (type === 'complete') {
      content.innerHTML = `
        <div class="status-complete">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#16a34a" stroke-width="1.5" style="margin-bottom: 12px;">
            <circle cx="12" cy="12" r="10"/>
            <path d="M9 12l2 2 4-4"/>
          </svg>
          <h4>Task Complete</h4>
          <p>${this.escapeHtml(message)}</p>
        </div>
      `;
    } else if (type === 'error') {
      content.innerHTML = `
        <div class="status-error">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#dc2626" stroke-width="1.5" style="margin-bottom: 12px;">
            <circle cx="12" cy="12" r="10"/>
            <line x1="15" y1="9" x2="9" y2="15"/>
            <line x1="9" y1="9" x2="15" y2="15"/>
          </svg>
          <h4>Error</h4>
          <p>${this.escapeHtml(message)}</p>
        </div>
      `;
    }
  }

  escapeHtml(text) {
    return text
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>');
  }
}