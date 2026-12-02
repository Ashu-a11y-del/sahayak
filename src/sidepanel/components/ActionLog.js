import { escapeHtml } from '../utils/escape.js';

const ACTION_LABELS = {
  click: 'Click',
  type: 'Type',
  select: 'Select',
  scroll: 'Scroll',
  done: 'Done'
};

const DECISION_LABELS = {
  approve: 'Approved',
  skip: 'Skipped',
  stop: 'Stopped'
};

const DECISION_BADGES = {
  approve: 'badge-success',
  skip: 'badge-warning',
  stop: 'badge-danger'
};

export class ActionLog {
  constructor({ container, onClear = null }) {
    this.container = container;
    this.onClear = onClear;
    this.entries = [];
    this.render();
  }

  setEntries(entries) {
    this.entries = Array.isArray(entries) ? [...entries] : [];
    this.render();
  }

  addEntry(entry) {
    if (!entry) return;
    this.entries.unshift(entry);
    this.render();
  }

  clear() {
    this.entries = [];
    this.render();
    if (this.onClear) this.onClear();
  }

  renderResult(entry) {
    const result = entry.result;
    if (!result) return '';

    if (entry.error) {
      return `<div class="log-error">Error: ${escapeHtml(entry.error)}</div>`;
    }
    if (result.skipped) {
      return '<div class="log-result">Skipped by user</div>';
    }
    if (result.dryRun) {
      return '<div class="log-result">Dry run - highlighted only</div>';
    }

    const pageState = result.pageState;
    const page = pageState
      ? `<div class="log-page-state">Page now: ${escapeHtml(pageState.title || 'unknown')} - ${
          Number(pageState.interactiveCount) || 0
        } interactive elements</div>`
      : '';

    return `<div class="log-result">Succeeded</div>${page}`;
  }

  render() {
    if (!this.container) return;

    if (this.entries.length === 0) {
      this.container.innerHTML = '<div class="empty-state" style="padding: 20px;"><p>No actions yet</p></div>';
      return;
    }

    this.container.innerHTML = this.entries
      .map(entry => {
        const proposal = entry.proposal || {};
        const targetLabel = proposal.target?.label || '';
        const value = proposal.value ? `<span class="log-value">${escapeHtml(proposal.value)}</span>` : '';

        return `
          <div class="log-entry">
            <div class="log-entry-header">
              <span class="badge ${DECISION_BADGES[entry.decision] || 'badge-info'}">${
                DECISION_LABELS[entry.decision] || entry.decision || 'logged'
              }</span>
              <span class="log-step">Step ${entry.step}</span>
              <span class="log-time">${new Date(entry.timestamp).toLocaleTimeString()}</span>
            </div>
            <div class="log-proposal">
              <span class="log-action">${ACTION_LABELS[proposal.action] || proposal.action || 'action'}</span>
              ${
                proposal.targetId !== undefined && proposal.targetId !== null
                  ? `<span class="log-target">#${proposal.targetId}</span>`
                  : ''
              }
              ${value}
            </div>
            ${targetLabel ? `<div class="log-reason">${escapeHtml(targetLabel)}</div>` : ''}
            <div class="log-reason">${escapeHtml(proposal.reason || '')}</div>
            ${this.renderResult(entry)}
          </div>
        `;
      })
      .join('');
  }
}
