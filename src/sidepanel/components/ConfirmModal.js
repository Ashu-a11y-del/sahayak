import { escapeHtml } from '../utils/escape.js';

export class ConfirmModal {
  constructor({ container }) {
    this.container = container;
    this.onConfirm = null;
    this.onCancel = null;
    this.open = false;
  }

  show({ title, message, details = [], confirmLabel = 'Confirm', cancelLabel = 'Cancel', onConfirm, onCancel }) {
    this.onConfirm = onConfirm || null;
    this.onCancel = onCancel || null;
    this.open = true;

    this.container.innerHTML = `
      <div class="modal-backdrop" role="presentation">
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="confirmModalTitle">
          <h4 id="confirmModalTitle" class="modal-title">${escapeHtml(title)}</h4>
          <p class="modal-message">${escapeHtml(message)}</p>
          ${details.length ? `
            <ul class="modal-details">
              ${details.map(detail => `<li>${escapeHtml(detail)}</li>`).join('')}
            </ul>
          ` : ''}
          <div class="modal-actions">
            <button id="confirmModalCancel" class="btn btn-secondary" type="button">${escapeHtml(cancelLabel)}</button>
            <button id="confirmModalConfirm" class="btn btn-danger" type="button">${escapeHtml(confirmLabel)}</button>
          </div>
        </div>
      </div>
    `;

    this.container.querySelector('#confirmModalCancel').addEventListener('click', () => this.cancel());
    this.container.querySelector('#confirmModalConfirm').addEventListener('click', () => this.confirm());

    this.container.querySelector('#confirmModalConfirm').focus();
  }

  confirm() {
    const handler = this.onConfirm;
    this.close();
    if (handler) handler();
  }

  cancel() {
    const handler = this.onCancel;
    this.close();
    if (handler) handler();
  }

  close() {
    this.open = false;
    this.onConfirm = null;
    this.onCancel = null;
    this.container.innerHTML = '';
  }
}
