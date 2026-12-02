import { renderMarkdown } from '../utils/markdown-renderer.js';
import { escapeHtml } from '../utils/escape.js';

export class ChatInterface {
  constructor({ container, language, onSendMessage }) {
    this.container = container;
    this.language = language;
    this.onSendMessage = onSendMessage;
    this.messages = [];
    this.streamingMessage = null;
    this.isLoading = false;
    this.render();
  }

  updateLanguage(language) {
    this.language = language;
  }

  render() {
    this.container.innerHTML = `
      <div class="chat-interface">
        <div id="chatMessages" class="chat-messages" role="log" aria-live="polite"></div>
        <div class="chat-input-area">
          <div class="chat-input-wrapper">
            <textarea 
              id="chatInput" 
              class="input textarea" 
              placeholder="Ask about this page..."
              rows="3"
            ></textarea>
          </div>
          <div class="chat-actions">
            <button id="sendBtn" class="btn btn-primary">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="22" y1="2" x2="11" y2="13"/>
                <polygon points="22 2 15 22 11 13 2 9 22 2"/>
              </svg>
              Send
            </button>
          </div>
        </div>
      </div>
    `;

    this.messagesEl = this.container.querySelector('#chatMessages');
    this.inputEl = this.container.querySelector('#chatInput');
    this.sendBtn = this.container.querySelector('#sendBtn');

    this.setupEventListeners();
    this.showWelcome();
  }

  setupEventListeners() {
    this.sendBtn.addEventListener('click', () => this.handleSend());
    
    this.inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.handleSend();
      }
    });

    this.inputEl.addEventListener('input', () => {
      this.sendBtn.disabled = !this.inputEl.value.trim();
    });
  }

  showWelcome() {
    this.messagesEl.innerHTML = `
      <div class="empty-state">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
        </svg>
        <p>Ask questions about the current page. I'll only use information from this page.</p>
      </div>
    `;
  }

  handleSend() {
    if (this.isLoading) return;

    const text = this.inputEl.value.trim();
    if (!text) return;
    
    this.addMessage({ role: 'user', content: text });
    this.inputEl.value = '';
    this.setLoading(true);
    this.onSendMessage(text);
  }

  addMessage(message) {
    this.messages.push(message);
    this.renderMessage(message);
    this.scrollToBottom();
  }

  setMessages(messages) {
    this.messages = Array.isArray(messages) ? [...messages] : [];
    this.streamingMessage = null;

    if (!this.messages.length) {
      this.showWelcome();
      return;
    }

    this.messagesEl.innerHTML = '';
    for (const message of this.messages) {
      this.renderMessage(message);
    }
    this.scrollToBottom();
  }

  renderMessage(message) {
    const div = document.createElement('div');
    div.className = `chat-message ${message.role}`;
    
    const groundedBadge = message.grounded === false ? 
      '<span class="badge badge-warning" style="margin-left: 8px;">Not in page</span>' : 
      message.grounded === true ? 
      '<span class="badge badge-success" style="margin-left: 8px;">From page</span>' : '';
    
    div.innerHTML = `
      <div class="message-header">
        <span class="message-role">${message.role === 'user' ? 'You' : 'Sahayak'}</span>
        ${groundedBadge}
      </div>
      <div class="message-content">${renderMarkdown(message.content)}</div>
    `;
    
    this.messagesEl.appendChild(div);
  }

  appendStreamChunk(chunk) {
    if (!this.streamingMessage) {
      this.streamingMessage = { role: 'assistant', content: '' };
      this.messages.push(this.streamingMessage);
      
      const div = document.createElement('div');
      div.className = 'chat-message assistant streaming';
      div.innerHTML = `
        <div class="message-header">
          <span class="message-role">Sahayak</span>
        </div>
        <div class="message-content"></div>
      `;
      this.messagesEl.appendChild(div);
      this.streamingMessage.element = div;
    }
    
    this.streamingMessage.content += chunk;
    this.streamingMessage.element.querySelector('.message-content').innerHTML = renderMarkdown(this.streamingMessage.content);
    this.scrollToBottom();
  }

  completeStream(message) {
    if (!this.streamingMessage) {
      this.addMessage(message);
      return;
    }

    const content = message?.content ?? this.streamingMessage.content;
    this.streamingMessage.content = content;
    this.streamingMessage.grounded = message?.grounded;

    const header = this.streamingMessage.element.querySelector('.message-header');
    const groundedBadge = message?.grounded === false
      ? '<span class="badge badge-warning" style="margin-left: 8px;">Not in page</span>'
      : message?.grounded === true
        ? '<span class="badge badge-success" style="margin-left: 8px;">From page</span>'
        : '';
    if (header && groundedBadge) {
      header.insertAdjacentHTML('beforeend', groundedBadge);
    }

    this.streamingMessage.element.querySelector('.message-content').innerHTML = renderMarkdown(content);
    this.streamingMessage.element.classList.remove('streaming');
    this.streamingMessage = null;
    this.scrollToBottom();
  }

  showError(error) {
    if (this.streamingMessage) {
      this.streamingMessage.element.remove();
      this.streamingMessage = null;
    }
    this.addMessage({ role: 'assistant', content: `Error: ${error}`, grounded: false });
  }

  showErrorWithRetry(error, onRetry) {
    if (this.streamingMessage) {
      this.completeStream({ content: this.streamingMessage.content });
    }

    const div = document.createElement('div');
    div.className = 'chat-message assistant error-message';
    div.innerHTML = `
      <div class="message-header">
        <span class="message-role">Sahayak</span>
        <span class="badge badge-danger">Error</span>
      </div>
      <div class="message-content">
        <p>${this.escapeHtml(error)}</p>
        <div class="error-actions">
          <button class="btn btn-secondary btn-sm retry-btn">Retry</button>
          <button class="btn btn-ghost btn-sm dismiss-btn">Dismiss</button>
        </div>
      </div>
    `;

    div.querySelector('.retry-btn').addEventListener('click', () => {
      div.remove();
      onRetry();
    });
    div.querySelector('.dismiss-btn').addEventListener('click', () => {
      div.remove();
    });

    this.messagesEl.appendChild(div);
    this.scrollToBottom();
  }

  escapeHtml(text) {
    return escapeHtml(text);
  }

  scrollToBottom() {
    this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
  }

  setLoading(isLoading) {
    this.isLoading = Boolean(isLoading);
    this.inputEl.disabled = this.isLoading;
    this.sendBtn.disabled = this.isLoading || !this.inputEl.value.trim();
    
    if (isLoading) {
      this.sendBtn.innerHTML = `
        <span class="spinner"></span>
        Thinking...
      `;
    } else {
      this.sendBtn.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <line x1="22" y1="2" x2="11" y2="13"/>
          <polygon points="22 2 15 22 11 13 2 9 22 2"/>
        </svg>
        Send
      `;
    }
  }
}