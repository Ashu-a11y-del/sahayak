import { escapeHtml } from '../utils/escape.js';
import { ActionLog } from './ActionLog.js';
import { ConfirmModal } from './ConfirmModal.js';

export class AgentControls {
  constructor({ container, language, onStartTask, onApprove, onSkip, onStop, onDryRunToggle, onFindElement, onClearLog, maxSteps }) {
    this.container = container;
    this.language = language;
    this.onStartTask = onStartTask;
    this.onApprove = onApprove;
    this.onSkip = onSkip;
    this.onStop = onStop;
    this.onDryRunToggle = onDryRunToggle;
    this.onFindElement = onFindElement;
    this.onClearLog = onClearLog;
    this.maxSteps = maxSteps || 20;
    this.state = 'idle';
    this.dryRun = false;
    this.logEntries = [];
    this.finding = false;
    this.currentProposal = null;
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
          <div class="agent-header-right">
            <span id="maxStepsLabel" class="text-sm text-muted">Max ${this.maxSteps} steps</span>
            <label class="dry-run-toggle">
              <input type="checkbox" id="dryRunToggle" ${this.dryRun ? 'checked' : ''}>
              <span>Dry Run</span>
            </label>
          </div>
        </div>
        
        <div id="findItArea" class="agent-section">
          <label class="label">Find It For Me</label>
          <div class="input-wrapper">
            <input type="text" id="findItInput" class="input" placeholder="e.g., the search box, the apply button">
            <button id="findItBtn" class="btn btn-secondary">Find</button>
          </div>
          <div id="findItResult" class="find-it-result"></div>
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
          <div id="actionLogContainer" class="log-entries"></div>
        </div>
      </div>
    `;

    this.actionLog = new ActionLog({
      container: this.container.querySelector('#actionLogContainer'),
      onClear: () => {
        if (this.onClearLog) this.onClearLog();
      }
    });
    this.actionLog.setEntries(this.logEntries);

    this.confirmModal = new ConfirmModal({
      container: document.getElementById('modalContainer') || this.container
    });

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
    const findItBtn = this.container.querySelector('#findItBtn');
    const findItInput = this.container.querySelector('#findItInput');

    findItBtn.addEventListener('click', () => this.findElement());
    findItInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this.findElement();
      }
    });

    startBtn.addEventListener('click', () => {
      const taskInput = this.container.querySelector('#taskInput');
      const instruction = taskInput.value.trim();
      if (instruction) {
        this.onStartTask(instruction);
      }
    });

    approveBtn.addEventListener('click', () => this.requestApproval());
    skipBtn.addEventListener('click', () => this.onSkip());
    stopBtn.addEventListener('click', () => this.onStop());

    dryRunToggle.addEventListener('change', (e) => {
      this.dryRun = e.target.checked;
      this.onDryRunToggle(this.dryRun);
    });

    clearLogBtn.addEventListener('click', () => {
      this.logEntries = [];
      this.actionLog.clear();
    });
  }

  requestApproval() {
    const proposal = this.currentProposal;

    if (proposal?.requiresExtraConfirm) {
      const details = [];
      if (proposal.target?.label) details.push(`Target: ${proposal.target.label}`);
      if (proposal.value) details.push(`Value: ${proposal.value}`);
      details.push('This action is hard or impossible to undo.');

      this.confirmModal.show({
        title: 'Confirm this action',
        message: proposal.reason || 'The agent wants to perform a consequential action.',
        details,
        confirmLabel: 'Yes, do it',
        cancelLabel: 'Cancel',
        onConfirm: () => this.onApprove(),
        onCancel: () => this.showProposal(proposal)
      });
      return;
    }

    this.onApprove();
  }

  setState(state, data = null) {
    this.state = state;
    this.updateUI();

    if (state === 'awaiting_approval' && data) {
      this.showProposal(data);
    } else if (state === 'completed') {
      this.showStatus('complete', data);
    } else if (state === 'failed') {
      this.showStatus('error', data);
    } else if (state === 'stopped') {
      this.showStatus('stopped', data);
    }
  }

  updateUI() {
    const taskArea = this.container.querySelector('#taskInputArea');
    const proposalArea = this.container.querySelector('#proposalArea');
    const statusArea = this.container.querySelector('#statusArea');
    const startBtn = this.container.querySelector('#startTaskBtn');
    const findItArea = this.container.querySelector('#findItArea');

    if (this.state === 'idle') {
      taskArea.style.display = 'block';
      proposalArea.style.display = 'none';
      statusArea.style.display = 'none';
      startBtn.disabled = false;
      if (findItArea) findItArea.style.display = 'block';
    } else if (this.state === 'running' || this.state === 'scanning' || this.state === 'reasoning' || this.state === 'awaiting_approval' || this.state === 'executing') {
      taskArea.style.display = 'none';
      proposalArea.style.display = this.state === 'awaiting_approval' ? 'block' : 'none';
      statusArea.style.display = 'none';
      startBtn.disabled = true;
      if (findItArea) findItArea.style.display = 'none';
    } else {
      taskArea.style.display = 'none';
      proposalArea.style.display = 'none';
      statusArea.style.display = 'block';
      startBtn.disabled = false;
      if (findItArea) findItArea.style.display = 'block';
    }
  }

  async findElement() {
    const input = this.container.querySelector('#findItInput');
    const query = input?.value.trim();
    if (!query || this.finding) return;

    this.setFinding(true);
    try {
      await this.onFindElement(query);
    } finally {
      this.setFinding(false);
    }
  }

  setFinding(finding) {
    this.finding = finding;
    const btn = this.container.querySelector('#findItBtn');
    const result = this.container.querySelector('#findItResult');
    if (!btn) return;

    btn.disabled = finding;
    btn.textContent = finding ? 'Finding...' : 'Find';

    if (finding && result) {
      result.innerHTML = `<div class="find-it-status">Looking for "${this.escapeHtml(this.container.querySelector('#findItInput')?.value.trim() || '')}"...</div>`;
    }
  }

  showFoundElement(element, reason) {
    const result = this.container.querySelector('#findItResult');
    if (!result) return;
    result.innerHTML = `
      <div class="find-it-found">
        <span class="badge badge-success">#${element.id}</span>
        <span class="find-it-label">${this.escapeHtml(element.label || element.elementType || 'element')}</span>
      </div>
      <div class="find-it-reason">${this.escapeHtml(reason)}</div>
    `;
  }

  showElementNotFound(error) {
    const result = this.container.querySelector('#findItResult');
    if (!result) return;
    result.innerHTML = `<div class="find-it-status find-it-error">${this.escapeHtml(error)}</div>`;
  }

  showProposal(proposal) {
    const content = this.container.querySelector('#proposalContent');
    const stepCounter = this.container.querySelector('#stepCounter');
    if (!content || !stepCounter) return;

    this.currentProposal = proposal;

    const approveBtn = this.container.querySelector('#approveBtn');
    if (approveBtn) {
      approveBtn.textContent = proposal.requiresExtraConfirm ? 'Confirm action' : 'Approve';
      approveBtn.classList.toggle('btn-warning', Boolean(proposal.requiresExtraConfirm));
    }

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
        ${proposal.target ? `
          <div class="proposal-target">
            <label class="label">Target Element</label>
            <code>#${proposal.target.id}</code>
            ${proposal.target.label ? `<span class="proposal-target-label">${this.escapeHtml(proposal.target.label)}</span>` : ''}
            ${proposal.target.elementType ? `<span class="badge badge-info">${this.escapeHtml(proposal.target.elementType)}</span>` : ''}
          </div>
        ` : proposal.targetId !== undefined ? `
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

    stepCounter.textContent = `Step ${proposal.step || this.logEntries.length + 1} of ${this.maxSteps}`;
  }

  addLogEntry(entry) {
    if (!entry) return;
    this.logEntries.unshift(entry);
    this.actionLog.setEntries(this.logEntries);
  }

  setLogEntries(entries) {
    this.logEntries = Array.isArray(entries) ? [...entries] : [];
    this.actionLog.setEntries(this.logEntries);
  }

  setMaxSteps(maxSteps) {
    if (!maxSteps) return;
    this.maxSteps = maxSteps;
    const counter = this.container.querySelector('#maxStepsLabel');
    if (counter) counter.textContent = `Max ${maxSteps} steps`;
  }

  renderLog() {
    if (this.actionLog) this.actionLog.setEntries(this.logEntries);
  }

  showStatus(type, message) {
    const content = this.container.querySelector('#statusContent');
    if (!content) return;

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
    } else if (type === 'stopped') {
      content.innerHTML = `
        <div class="status-stopped">
          <h4>Task Stopped</h4>
          <p>${this.escapeHtml(message || 'You stopped the agent.')}</p>
        </div>
      `;
    } else {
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
    return escapeHtml(text);
  }
}