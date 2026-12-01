import { MessageType, Language } from '../shared/types.js';
import { STORAGE_KEYS, DEFAULT_PREFERENCES } from '../shared/constants.js';
import { showToast } from './utils/toast.js';
import { renderMarkdown } from './utils/markdown-renderer.js';
import { apiClient } from '../background/api-client.js';
import { SummarySchema, ChatResponseSchema, VisualQAResponseSchema } from '../lib/schema-validator.js';
import { YOUTUBE_URL_REGEX } from '../shared/constants.js';
import { z } from 'zod';

class SahayakApp {
  constructor() {
    this.currentTab = 'summarize';
    this.language = 'english';
    this.settings = null;
    this.profile = null;
    this.skills = [];
    this.actionLogs = [];
    this.agentState = null;
    this.chatHistory = [];
    this.currentSummary = null;
    this.isPuterReady = false;
    
    this.init();
  }

  async init() {
    await this.loadSettings();
    this.setupTabs();
    this.setupLanguageToggle();
    this.setupStopButton();
    this.loadComponents();
    this.setupMessageListener();
    this.checkAgentState();
    await this.initPuter();
  }

  async initPuter() {
    try {
      await apiClient.init();
      this.isPuterReady = true;
      console.log('Puter.js initialized');
    } catch (error) {
      console.warn('Puter.js not available:', error.message);
      showToast('Puter.js not loaded. AI features require Puter.js script.', 'warning');
    }
  }

  async loadSettings() {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: MessageType.GET_SETTINGS }, (response) => {
        if (response?.settings) {
          this.settings = response.settings.preferences;
          this.profile = response.settings.profile;
          this.language = this.settings.language || 'english';
        }
        resolve();
      });
    });
  }

  setupTabs() {
    const tabBtns = document.querySelectorAll('.tab-btn');
    
    tabBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab;
        this.switchTab(tab);
      });
    });
  }

  switchTab(tab) {
    this.currentTab = tab;
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    document.querySelectorAll('.tab-panel').forEach(panel => {
      panel.classList.toggle('active', panel.id === `${tab}Tab`);
    });
  }

  setupLanguageToggle() {
    const toggle = document.getElementById('languageToggle');
    toggle.value = this.language;
    toggle.addEventListener('change', async (e) => {
      this.language = e.target.value;
      await this.saveLanguagePreference();
      this.updateComponentsLanguage();
    });
  }

  async saveLanguagePreference() {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ 
        type: MessageType.SAVE_SETTINGS, 
        settings: { language: this.language } 
      }, resolve);
    });
  }

  updateComponentsLanguage() {
    if (this.summarizeView) this.summarizeView.updateLanguage(this.language);
    if (this.chatInterface) this.chatInterface.updateLanguage(this.language);
    if (this.agentControls) this.agentControls.updateLanguage(this.language);
  }

  setupStopButton() {
    const btn = document.getElementById('stopAgentBtn');
    btn.addEventListener('click', async () => {
      await chrome.runtime.sendMessage({ type: MessageType.USER_DECISION, decision: 'stop' });
      this.hideStopButton();
    });
  }

  showStopButton() {
    document.getElementById('stopAgentBtn').style.display = 'inline-flex';
  }

  hideStopButton() {
    document.getElementById('stopAgentBtn').style.display = 'none';
  }

  loadComponents() {
    this.loadSummarizeView();
    this.loadChatInterface();
    this.loadAgentControls();
    this.loadSkillsManager();
    this.loadSettingsPanel();
  }

  loadSummarizeView() {
    import('./components/SummaryView.js').then(module => {
      this.summarizeView = new module.SummaryView({
        container: document.getElementById('summarizeView'),
        language: this.language,
        onSummarizePage: () => this.summarizeCurrentPage(),
        onSummarizeYouTube: (url) => this.summarizeYouTube(url)
      });
    });
  }

  loadChatInterface() {
    import('./components/ChatInterface.js').then(module => {
      this.chatInterface = new module.ChatInterface({
        container: document.getElementById('chatInterface'),
        language: this.language,
        onSendMessage: (question) => this.sendChatMessage(question)
      });
    });
  }

  loadAgentControls() {
    import('./components/AgentControls.js').then(module => {
      this.agentControls = new module.AgentControls({
        container: document.getElementById('agentControls'),
        language: this.language,
        onStartTask: (instruction) => this.startAgentTask(instruction),
        onApprove: () => this.approveAgentAction(),
        onSkip: () => this.skipAgentAction(),
        onStop: () => this.stopAgent(),
        onDryRunToggle: (enabled) => this.toggleDryRun(enabled)
      });
    });
  }

  loadSkillsManager() {
    import('./components/SkillsManager.js').then(module => {
      this.skillsManager = new module.SkillsManager({
        container: document.getElementById('skillsManager'),
        language: this.language,
        onRunSkill: (skill) => this.runSkill(skill)
      });
      this.loadSkills();
    });
  }

  loadSettingsPanel() {
    import('./components/SettingsPanel.js').then(module => {
      this.settingsPanel = new module.SettingsPanel({
        container: document.getElementById('settingsPanel'),
        language: this.language,
        settings: this.settings,
        profile: this.profile,
        onSaveSettings: (settings) => this.saveSettings(settings),
        onSaveProfile: (profile) => this.saveProfile(profile),
        onValidateApiKey: () => Promise.resolve(true)
      });
    });
  }

  setupMessageListener() {
    chrome.runtime.onMessage.addListener((message) => {
      this.handleBackgroundMessage(message);
    });
  }

  handleBackgroundMessage(message) {
    switch (message.type) {
      case MessageType.ACTION_PROPOSAL:
        this.agentControls?.showProposal(message.proposal);
        this.showStopButton();
        break;
      case MessageType.STEP_COMPLETE:
        this.agentControls?.addLogEntry(message.logEntry);
        break;
      case MessageType.AGENT_COMPLETE:
        this.agentControls?.setState('complete', message.summary);
        this.hideStopButton();
        break;
      case MessageType.AGENT_ERROR:
        this.agentControls?.setState('error', message.error);
        this.hideStopButton();
        showToast(message.error, 'error');
        break;
      case MessageType.ERROR:
        showToast(message.message, 'error');
        break;
    }
  }

  async checkAgentState() {
    const state = await chrome.runtime.sendMessage({ type: 'GET_AGENT_STATE' });
    if (state && state.status !== 'idle') {
      this.agentState = state;
      this.showStopButton();
      if (state.status === 'awaiting_approval' && state.pendingProposal) {
        this.agentControls?.showProposal(state.pendingProposal);
      }
      this.agentControls?.setState(state.status);
    }
  }

  async summarizeCurrentPage() {
    if (!this.isPuterReady) {
      showToast('Puter.js not ready. Please wait...', 'warning');
      return;
    }

    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.url) return;

      const pageCheck = await chrome.runtime.sendMessage({ type: 'CHECK_PAGE_SAFETY', url: tab.url });
      if (pageCheck?.blocked) {
        showToast(`Cannot summarize: ${pageCheck.reason}`, 'error');
        return;
      }

      this.summarizeView?.showLoading(true);
      showToast('Extracting article content...', 'info');

      const response = await chrome.tabs.sendMessage(tab.id, { type: MessageType.EXTRACT_ARTICLE });
      if (!response?.content?.textContent) {
        showToast('Could not extract article content', 'error');
        this.summarizeView?.showLoading(false);
        return;
      }

      showToast('Generating summary with AI...', 'info');
      const summary = await this.generateSummary(response.content.textContent, this.language);
      
      this.summarizeView?.showLoading(false);
      this.handleSummaryResult({ ...summary, source: 'article', url: tab.url });
      showToast('Summary complete!', 'success');
    } catch (error) {
      this.summarizeView?.showLoading(false);
      showToast(`Summarization failed: ${error.message}`, 'error');
    }
  }

  async summarizeYouTube(url) {
    if (!this.isPuterReady) {
      showToast('Puter.js not ready. Please wait...', 'warning');
      return;
    }

    try {
      const match = url.match(YOUTUBE_URL_REGEX);
      if (!match) {
        showToast('Invalid YouTube URL', 'error');
        return;
      }

      const videoId = match[1];
      this.summarizeView?.showLoading(true);
      showToast('Fetching transcript...', 'info');

      const transcript = await this.fetchYouTubeTranscript(videoId);
      if (!transcript) {
        showToast('No transcript available for this video', 'error');
        this.summarizeView?.showLoading(false);
        return;
      }

      showToast('Generating summary with AI...', 'info');
      const summary = await this.generateYouTubeSummary(transcript, this.language, videoId);
      
      this.summarizeView?.showLoading(false);
      this.handleSummaryResult({ ...summary, source: 'youtube', url, videoId });
      showToast('Summary complete!', 'success');
    } catch (error) {
      this.summarizeView?.showLoading(false);
      showToast(`YouTube summarization failed: ${error.message}`, 'error');
    }
  }

  async fetchYouTubeTranscript(videoId) {
    try {
      const response = await fetch(`https://www.youtube.com/api/timedtext?v=${videoId}&fmt=json3`);
      if (!response.ok) return null;
      const data = await response.json();
      const events = data.events || [];
      return events
        .filter(e => e.segs)
        .map(e => ({
          start: e.tStartMs / 1000,
          text: e.segs.map(s => s.utf8).join('')
        }))
        .filter(e => e.text.trim());
    } catch {
      return null;
    }
  }

  async generateSummary(content, language) {
    const langInstruction = language === 'hinglish' 
      ? 'Respond in Hinglish (Hindi written in English script).'
      : 'Respond in English.';

    const prompt = `Summarize the following article. ${langInstruction}

Return ONLY valid JSON with:
- tldr: one-line summary (max 500 chars)
- keyPoints: exactly 5 key points (each max 300 chars)
- nextSteps: up to 5 suggested next steps (each max 200 chars)

Article content:
${content.slice(0, 15000)}`;

    return apiClient.chat(prompt, { schema: SummarySchema });
  }

  async generateYouTubeSummary(transcript, language, videoId) {
    const langInstruction = language === 'hinglish' 
      ? 'Respond in Hinglish (Hindi written in English script).'
      : 'Respond in English.';

    const transcriptText = transcript.map(t => `[${this.formatTime(t.start)}] ${t.text}`).join('\n');
    
    const prompt = `Summarize this YouTube video transcript. ${langInstruction}

Return ONLY valid JSON with:
- tldr: one-line summary (max 500 chars)
- keyPoints: exactly 5 key points (each max 300 chars)
- nextSteps: up to 5 suggested next steps (each max 200 chars)
- chapters: array of {timestamp: seconds, title: string} for key moments

Transcript:
${transcriptText.slice(0, 15000)}`;

    const result = await apiClient.chat(prompt, { 
      schema: SummarySchema.extend({
        chapters: z.array(z.object({ timestamp: z.number(), title: z.string() })).optional()
      })
    });

    if (result.chapters) {
      result.chapters = result.chapters.map(c => ({
        ...c,
        url: `https://www.youtube.com/watch?v=${videoId}&t=${Math.floor(c.timestamp)}`
      }));
    }
    return result;
  }

  formatTime(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  async sendChatMessage(question) {
    if (!this.isPuterReady) {
      showToast('Puter.js not ready. Please wait...', 'warning');
      return;
    }

    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id) return;

      this.chatHistory.push({ role: 'user', content: question });
      this.chatInterface?.addMessage({ role: 'user', content: question });
      this.chatInterface?.setLoading(true);

      const response = await chrome.tabs.sendMessage(tab.id, { type: MessageType.GET_PAGE_CONTEXT, maxChars: 15000 });
      if (!response?.text) {
        this.chatInterface?.showError('Could not get page content');
        this.chatInterface?.setLoading(false);
        return;
      }

      const langInstruction = this.language === 'hinglish' 
        ? 'Respond in Hinglish (Hindi written in English script).'
        : 'Respond in English.';

      const prompt = `You are an AI assistant that answers questions based ONLY on the provided page content. 
If the answer is not in the page content, say "I cannot find this information on the current page."
${langInstruction}

Page content:
${response.text}

Conversation history:
${this.chatHistory.slice(-10).map(m => `${m.role}: ${m.content}`).join('\n')}

Current question: ${question}

Return ONLY valid JSON with:
- answer: your response
- grounded: boolean (true if answer comes from page content)`;

      const result = await apiClient.chat(prompt, { schema: ChatResponseSchema });
      
      this.chatHistory.push({ role: 'assistant', content: result.answer, grounded: result.grounded });
      this.chatInterface?.addMessage({ role: 'assistant', content: result.answer, grounded: result.grounded });
      this.chatInterface?.setLoading(false);
    } catch (error) {
      this.chatInterface?.setLoading(false);
      this.chatInterface?.showError(`Chat failed: ${error.message}`);
    }
  }

  async startAgentTask(instruction) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      this.agentControls?.setState('running');
      this.showStopButton();
      chrome.runtime.sendMessage({ 
        type: MessageType.START_AGENT_TASK, 
        instruction,
        tabId: tab.id
      });
    }
  }

  async approveAgentAction() {
    await chrome.runtime.sendMessage({ type: MessageType.USER_DECISION, decision: 'approve' });
  }

  async skipAgentAction() {
    await chrome.runtime.sendMessage({ type: MessageType.USER_DECISION, decision: 'skip' });
  }

  async stopAgent() {
    await chrome.runtime.sendMessage({ type: MessageType.USER_DECISION, decision: 'stop' });
    this.hideStopButton();
    this.agentControls?.setState('idle');
  }

  async toggleDryRun(enabled) {
    await chrome.runtime.sendMessage({ type: 'TOGGLE_DRY_RUN', enabled });
  }

  async loadSkills() {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: 'GET_SKILLS' }, (response) => {
        if (response?.skills) {
          this.skills = response.skills;
        }
        resolve();
      });
    });
  }

  async runSkill(skill) {
    if (!this.isPuterReady) {
      showToast('Puter.js not ready. Please wait...', 'warning');
      return;
    }

    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id) return;

      const response = await chrome.tabs.sendMessage(tab.id, { type: MessageType.GET_PAGE_CONTEXT, maxChars: 15000 });
      const pageContext = response?.text || '';
      
      const profile = await this.getProfile();
      const profileContext = `Name: ${profile.name}\nCollege: ${profile.college}\nSkills: ${(profile.skills || []).join(', ')}`;
      
      let prompt = skill.prompt
        .replace(/{{pageContext}}/g, pageContext)
        .replace(/{{selection}}/g, '')
        .replace(/{{profile}}/g, profileContext);
      
      const result = await apiClient.chat(prompt);
      this.chatInterface?.addMessage({ role: 'assistant', content: result, grounded: true });
      this.switchTab('chat');
    } catch (error) {
      showToast(`Skill failed: ${error.message}`, 'error');
    }
  }

  async getProfile() {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: MessageType.GET_PROFILE }, (response) => {
        resolve(response?.profile || {});
      });
    });
  }

  async saveSettings(settings) {
    await chrome.runtime.sendMessage({ type: MessageType.SAVE_SETTINGS, settings });
    this.settings = { ...this.settings, ...settings };
    showToast('Settings saved', 'success');
  }

  async saveProfile(profile) {
    await chrome.runtime.sendMessage({ type: MessageType.SAVE_PROFILE, profile });
    this.profile = profile;
    showToast('Profile saved', 'success');
  }

  handleSummaryResult(data) {
    this.currentSummary = data;
    this.summarizeView?.render(data);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new SahayakApp();
});