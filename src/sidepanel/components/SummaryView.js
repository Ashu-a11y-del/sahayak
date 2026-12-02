import { escapeHtml } from '../utils/escape.js';
import { formatTimestamp, buildYouTubeChapterUrl } from '../utils/timestamp-parser.js';

export class SummaryView {
  constructor({ container, language, onSummarizePage, onSummarizeYouTube }) {
    this.container = container;
    this.language = language;
    this.onSummarizePage = onSummarizePage;
    this.onSummarizeYouTube = onSummarizeYouTube;
    this.currentData = null;
    this.renderUI();
  }

  updateLanguage(language) {
    this.language = language;
    if (this.currentData) {
      this.renderSummary(this.currentData);
    }
  }

  renderUI() {
    this.container.innerHTML = `
      <div class="summarize-view">
        <div class="summarize-actions">
          <button id="summarizePageBtn" class="btn btn-primary">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
              <polyline points="14 2 14 8 20 8"/>
              <line x1="16" y1="13" x2="8" y2="13"/>
              <line x1="16" y1="17" x2="8" y2="17"/>
            </svg>
            Summarize Current Page
          </button>
          <div class="divider-vertical"></div>
          <div class="youtube-input-group">
            <input type="url" id="youtubeUrl" class="input" placeholder="Paste YouTube URL...">
            <button id="summarizeYouTubeBtn" class="btn btn-secondary">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M23.498 6.186a3.166 3.166 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.166 3.166 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.166 3.166 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.166 3.166 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12 9.545 15.568z"/>
              </svg>
              Summarize
            </button>
          </div>
        </div>
        <div id="summaryResult" class="summary-result"></div>
      </div>
    `;

    this.setupEventListeners();
  }

  setupEventListeners() {
    const pageBtn = this.container.querySelector('#summarizePageBtn');
    const youtubeBtn = this.container.querySelector('#summarizeYouTubeBtn');
    const youtubeInput = this.container.querySelector('#youtubeUrl');

    pageBtn.addEventListener('click', () => this.onSummarizePage());
    
    youtubeBtn.addEventListener('click', () => {
      const url = youtubeInput.value.trim();
      if (url) this.onSummarizeYouTube(url);
    });

    youtubeInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') youtubeBtn.click();
    });
  }

  renderSummary(data) {
    this.currentData = data;
    const resultEl = this.container.querySelector('#summaryResult');
    
    if (!data) {
      resultEl.innerHTML = `
        <div class="empty-state">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
            <polyline points="14 2 14 8 20 8"/>
            <line x1="16" y1="13" x2="8" y2="13"/>
            <line x1="16" y1="17" x2="8" y2="17"/>
          </svg>
          <p>Click "Summarize Current Page" or enter a YouTube URL to get a summary.</p>
        </div>
      `;
      return;
    }

    const chaptersHtml = data.chapters?.length ? `
      <div class="summary-section">
        <h4>Chapters</h4>
        <ul class="chapters-list">
          ${data.chapters.map(c => `
            <li>
              <a href="${this.chapterUrl(c, data.videoId)}" target="_blank" rel="noopener">
                <span class="chapter-time">${formatTimestamp(c.timestamp)}</span>
                <span class="chapter-title">${this.escapeHtml(c.title)}</span>
              </a>
            </li>
          `).join('')}
        </ul>
      </div>
    ` : '';

    resultEl.innerHTML = `
      <div class="summary-card">
        <div class="summary-header">
          <span class="badge badge-info">${data.source === 'youtube' ? 'YouTube' : 'Article'}</span>
          <span class="summary-language">${this.language === 'hinglish' ? 'Hinglish' : 'English'}</span>
        </div>
        
        <div class="summary-section">
          <h4>TL;DR</h4>
          <p class="tldr">${this.escapeHtml(data.tldr)}</p>
        </div>
        
        <div class="summary-section">
          <h4>Key Points</h4>
          <ol class="key-points">
            ${data.keyPoints.map(p => `<li>${this.escapeHtml(p)}</li>`).join('')}
          </ol>
        </div>
        
        <div class="summary-section">
          <h4>What to Do Next</h4>
          <ul class="next-steps">
            ${data.nextSteps.map(s => `<li>${this.escapeHtml(s)}</li>`).join('')}
          </ul>
        </div>
        
        ${chaptersHtml}
      </div>
    `;
  }

  chapterUrl(chapter, videoId) {
    const candidate = chapter?.url || (videoId ? buildYouTubeChapterUrl(videoId, chapter?.timestamp) : '');
    if (!candidate) return '#';

    const safe = String(candidate).startsWith('https://www.youtube.com/')
      ? String(candidate)
      : videoId
        ? buildYouTubeChapterUrl(videoId, chapter?.timestamp)
        : '#';

    return escapeHtml(safe);
  }

  escapeHtml(text) {
    return escapeHtml(text);
  }

  showLoading(isLoading) {
    const pageBtn = this.container.querySelector('#summarizePageBtn');
    const youtubeBtn = this.container.querySelector('#summarizeYouTubeBtn');
    const youtubeInput = this.container.querySelector('#youtubeUrl');
    
    if (pageBtn) pageBtn.disabled = isLoading;
    if (youtubeBtn) youtubeBtn.disabled = isLoading;
    if (youtubeInput) youtubeInput.disabled = isLoading;
    
    if (isLoading) {
      pageBtn.innerHTML = `
        <span class="spinner"></span>
        Summarizing...
      `;
    } else {
      pageBtn.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
          <polyline points="14 2 14 8 20 8"/>
          <line x1="16" y1="13" x2="8" y2="13"/>
          <line x1="16" y1="17" x2="8" y2="17"/>
        </svg>
        Summarize Current Page
      `;
    }
  }
}