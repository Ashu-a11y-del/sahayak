import { escapeHtml } from '../utils/escape.js';
import { renderMarkdown } from '../utils/markdown-renderer.js';

export class ScreenshotCapture {
  constructor({ container, language, onCapture, onVisualQA }) {
    this.container = container;
    this.language = language;
    this.onCapture = onCapture;
    this.onVisualQA = onVisualQA;
    this.capturedImage = null;
    this.selectionMode = false;
    this.render();
  }

  updateLanguage(language) {
    this.language = language;
    this.render();
  }

  render() {
    this.container.innerHTML = `
      <div class="screenshot-capture">
        <div class="card">
          <h3 class="card-title">${this.language === 'hinglish' ? 'Screenshot aur Visual Q&A' : 'Screenshot & Visual Q&A'}</h3>
          <p class="text-muted text-sm mb-12">${this.language === 'hinglish' ? 'Screen capture karein aur visual content ke baare mein sawal poochein' : 'Capture screen and ask questions about visual content'}</p>
          
          <div class="capture-options">
            <button id="captureFullBtn" class="btn btn-primary">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
                <circle cx="8.5" cy="8.5" r="1.5"/>
                <polyline points="21 15 16 10 5 21"/>
              </svg>
              ${this.language === 'hinglish' ? 'Poora Tab Capture Karein' : 'Capture Full Tab'}
            </button>
            <button id="captureRegionBtn" class="btn btn-secondary">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
                <path d="M9 9h6v6H9z"/>
              </svg>
              ${this.language === 'hinglish' ? 'Area Select Karein' : 'Select Region'}
            </button>
          </div>
          
          <div id="previewArea" class="preview-area" style="display: none;">
            <label class="label">${this.language === 'hinglish' ? 'Captured Image' : 'Captured Image'}</label>
            <div class="image-preview">
              <img id="previewImg" src="" alt="Screenshot preview">
              <button id="retakeBtn" class="btn btn-ghost btn-sm" style="position: absolute; top: 8px; right: 8px;">
                ${this.language === 'hinglish' ? 'Dubara' : 'Retake'}
              </button>
            </div>
          </div>
          
          <div id="questionArea" class="question-area" style="display: none;">
            <label class="label">${this.language === 'hinglish' ? 'Apna Sawal Puchein' : 'Ask Your Question'}</label>
            <textarea id="visualQuestion" class="input textarea" rows="3" placeholder="${this.language === 'hinglish' ? 'Is image ke baare mein kya janna chahte hain?' : 'What do you want to know about this image?'}"></textarea>
            <button id="askVisualBtn" class="btn btn-primary mt-8" style="width: 100%;">
              ${this.language === 'hinglish' ? 'Sawal Poocho' : 'Ask Question'}
            </button>
          </div>
          
          <div id="answerArea" class="answer-area" style="display: none;">
            <label class="label">${this.language === 'hinglish' ? 'Jawab' : 'Answer'}</label>
            <div id="visualAnswer" class="answer-content"></div>
          </div>
        </div>
      </div>
    `;

    this.setupEventListeners();
  }

  setupEventListeners() {
    const captureFullBtn = this.container.querySelector('#captureFullBtn');
    const captureRegionBtn = this.container.querySelector('#captureRegionBtn');
    const retakeBtn = this.container.querySelector('#retakeBtn');
    const askVisualBtn = this.container.querySelector('#askVisualBtn');
    const visualQuestion = this.container.querySelector('#visualQuestion');

    captureFullBtn.addEventListener('click', () => this.captureFullTab());
    captureRegionBtn.addEventListener('click', () => this.startRegionSelection());
    retakeBtn?.addEventListener('click', () => this.resetCapture());
    askVisualBtn?.addEventListener('click', () => this.askVisualQuestion());
    visualQuestion?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.askVisualQuestion();
      }
    });
  }

  async captureFullTab() {
    try {
      this.showLoading(true);
      const imageData = await this.onCapture({ fullTab: true });
      this.capturedImage = imageData;
      this.showPreview(imageData);
    } catch (error) {
      this.showError(error.message);
    } finally {
      this.showLoading(false);
    }
  }

  async startRegionSelection() {
    try {
      this.showLoading(true);
      const imageData = await this.onCapture({ fullTab: false, region: true });
      this.capturedImage = imageData;
      this.showPreview(imageData);
    } catch (error) {
      this.showError(error.message);
    } finally {
      this.showLoading(false);
    }
  }

  showPreview(imageData) {
    const previewArea = this.container.querySelector('#previewArea');
    const questionArea = this.container.querySelector('#questionArea');
    const answerArea = this.container.querySelector('#answerArea');
    const previewImg = this.container.querySelector('#previewImg');

    previewImg.src = imageData;
    previewArea.style.display = 'block';
    questionArea.style.display = 'block';
    answerArea.style.display = 'none';
  }

  resetCapture() {
    this.capturedImage = null;
    const previewArea = this.container.querySelector('#previewArea');
    const questionArea = this.container.querySelector('#questionArea');
    const answerArea = this.container.querySelector('#answerArea');
    const visualQuestion = this.container.querySelector('#visualQuestion');

    previewArea.style.display = 'none';
    questionArea.style.display = 'none';
    answerArea.style.display = 'none';
    if (visualQuestion) visualQuestion.value = '';
  }

  async askVisualQuestion() {
    const visualQuestion = this.container.querySelector('#visualQuestion');
    const question = visualQuestion?.value.trim();
    
    if (!question || !this.capturedImage) return;

    const answerArea = this.container.querySelector('#answerArea');
    const visualAnswer = this.container.querySelector('#visualAnswer');
    const askBtn = this.container.querySelector('#askVisualBtn');

    askBtn.disabled = true;
    askBtn.innerHTML = `<span class="spinner"></span> ${this.language === 'hinglish' ? 'Soch rahe hain...' : 'Thinking...'}`;
    answerArea.style.display = 'block';
    visualAnswer.innerHTML = '<div class="loading"><span class="spinner"></span> Generating answer...</div>';

    try {
      const answer = await this.onVisualQA(this.capturedImage, question);
      this.showAnswer(answer);
    } catch (error) {
      visualAnswer.innerHTML = `<div class="error">Error: ${escapeHtml(error.message)}</div>`;
    } finally {
      askBtn.disabled = false;
      askBtn.textContent = this.language === 'hinglish' ? 'Sawal Poocho' : 'Ask Question';
    }
  }

  showAnswer(answer) {
    const answerArea = this.container.querySelector('#answerArea');
    const visualAnswer = this.container.querySelector('#visualAnswer');
    answerArea.style.display = 'block';
    visualAnswer.innerHTML = renderMarkdown(answer);
  }

  showLoading(loading) {
    const captureFullBtn = this.container.querySelector('#captureFullBtn');
    const captureRegionBtn = this.container.querySelector('#captureRegionBtn');
    
    if (loading) {
      captureFullBtn.disabled = true;
      captureRegionBtn.disabled = true;
      captureFullBtn.innerHTML = `<span class="spinner"></span> ${this.language === 'hinglish' ? 'Capture ho raha hai...' : 'Capturing...'}`;
    } else {
      captureFullBtn.disabled = false;
      captureRegionBtn.disabled = false;
      captureFullBtn.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
          <circle cx="8.5" cy="8.5" r="1.5"/>
          <polyline points="21 15 16 10 5 21"/>
        </svg>
        ${this.language === 'hinglish' ? 'Poora Tab Capture Karein' : 'Capture Full Tab'}
      `;
    }
  }

  showError(message) {
    const answerArea = this.container.querySelector('#answerArea');
    const visualAnswer = this.container.querySelector('#visualAnswer');
    answerArea.style.display = 'block';
    visualAnswer.innerHTML = `<div class="error">${escapeHtml(message)}</div>`;
  }
}