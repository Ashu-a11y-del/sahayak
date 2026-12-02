import { MessageType } from '../shared/types.js';
import { showToast } from './utils/toast.js';
import { useChat } from './hooks/useChat.js';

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
    this.chatStore = useChat();
    this.currentSummary = null;
    this.pendingScreenshot = new Map();
    this.pendingVisualQA = new Map();
    this.pendingFind = null;
    this.modelStatus = null;
    
    this.init();
  }

  async init() {
    await this.loadSettings();
    this.applyTheme();
    this.setupTabs();
    this.setupLanguageToggle();
    this.setupStopButton();
    await this.loadComponents();
    this.setupMessageListener();
    await this.checkAgentState();
    this.loadModelStatus();
    this.restoreChat();
    this.handleInitialHash();
  }

  handleInitialHash() {
    const hash = (window.location.hash || '').replace('#', '');
    if (!hash) return;
    const tab = document.querySelector(`.tab-btn[data-tab="${hash}"]`);
    if (tab) {
      this.switchTab(hash);
      return;
    }
    if (hash === 'profile') {
      this.switchTab('settings');
      const editor = document.getElementById('profileEditorContainer');
      if (editor) editor.scrollIntoView({ block: 'center' });
    }
  }

  applyTheme() {
    const theme = this.settings?.theme || 'system';
    document.documentElement.setAttribute('data-theme', theme);
  }

  async restoreChat() {
    try {
      const history = await this.chatStore.restore();
      this.chatHistory = history;
      if (history.length && this.chatInterface) {
        this.chatInterface.setMessages(history);
      }
    } catch {
      // storage unavailable, chat history stays in memory only
    }
  }

  loadModelStatus() {
    chrome.runtime.sendMessage({ type: MessageType.GET_MODEL_STATUS }, (response) => {
      if (response?.status) {
        this.modelStatus = response.status;
        this.updateModelIndicator();
      }
    });
  }

  async loadSettings() {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: MessageType.GET_SETTINGS }, (response) => {
        if (response?.settings) {
          this.settings = response.settings.preferences;
          this.profile = response.settings.profile;
          this.credentials = response.settings.credentials;
          this.blockedSites = response.settings.blockedSites || [];
          this.language = this.settings.language || this.profile?.preferredLanguage || 'english';
        }
        resolve();
      });
    });
  }

  setupTabs() {
    const tabBtns = document.querySelectorAll('.tab-btn');
    
    tabBtns.forEach(btn => {
      const button = /** @type {HTMLElement} */ (btn);
      button.addEventListener('click', () => {
        const tab = button.dataset.tab;
        this.switchTab(tab);
      });
    });
  }

  switchTab(tab) {
    this.currentTab = tab;
    document.querySelectorAll('.tab-btn').forEach(btn => {
      const button = /** @type {HTMLElement} */ (btn);
      button.classList.toggle('active', button.dataset.tab === tab);
    });
    document.querySelectorAll('.tab-panel').forEach(panel => {
      const section = /** @type {HTMLElement} */ (panel);
      section.classList.toggle('active', section.id === `${tab}Tab`);
    });
  }

  setupLanguageToggle() {
    import('./components/LanguageToggle.js').then(module => {
      this.languageToggle = new module.LanguageToggle({
        container: document.getElementById('languageToggleContainer'),
        language: this.language,
        onChange: async (language) => {
          this.language = language;
          await this.saveLanguagePreference();
          this.updateComponentsLanguage();
        }
      });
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
    if (this.skillsManager) this.skillsManager.updateLanguage(this.language);
    if (this.settingsPanel) this.settingsPanel.updateLanguage(this.language);
    if (this.screenshotCapture) this.screenshotCapture.updateLanguage(this.language);
  }

  setupStopButton() {
    const btn = document.getElementById('stopAgentBtn');
    if (!btn) return;

    btn.addEventListener('click', async () => {
      try {
        await chrome.runtime.sendMessage({ type: MessageType.USER_DECISION, decision: 'stop' });
        await chrome.runtime.sendMessage({ type: MessageType.CLEAR_AGENT_STATE });
      } catch {
        // the background worker may already be gone
      }

      this.agentControls?.setState('stopped', 'Stopped by user');
      showToast('Agent stopped', 'info');
    });
  }

  showStopButton() {
    const btn = document.getElementById('stopAgentBtn');
    if (btn) btn.classList.add('stop-active');
  }

  hideStopButton() {
    const btn = document.getElementById('stopAgentBtn');
    if (btn) btn.classList.remove('stop-active');
  }

  updateStopButton(status) {
    const running = ['scanning', 'reasoning', 'awaiting_approval', 'executing'].includes(status);
    if (running) {
      this.showStopButton();
    } else {
      this.hideStopButton();
    }
  }

  loadComponents() {
    return Promise.all([
      this.loadSummarizeView(),
      this.loadChatInterface(),
      this.loadScreenshotCapture(),
      this.loadAgentControls(),
      this.loadSkillsManager(),
      this.loadSettingsPanel()
    ]);
  }

  loadSummarizeView() {
    return import('./components/SummaryView.js').then(module => {
      this.summarizeView = new module.SummaryView({
        container: document.getElementById('summarizeView'),
        language: this.language,
        onSummarizePage: () => this.summarizeCurrentPage(),
        onSummarizeYouTube: (url) => this.summarizeYouTube(url)
      });
    });
  }

  loadChatInterface() {
    return import('./components/ChatInterface.js').then(module => {
      this.chatInterface = new module.ChatInterface({
        container: document.getElementById('chatInterface'),
        language: this.language,
        onSendMessage: (question) => this.sendChatMessage(question)
      });
    });
  }

  loadScreenshotCapture() {
    return import('./components/ScreenshotCapture.js').then(module => {
      this.screenshotCapture = new module.ScreenshotCapture({
        container: document.getElementById('screenshotCapture'),
        language: this.language,
        onCapture: (options) => this.captureScreenshot(options),
        onVisualQA: (image, question) => this.askVisualQuestion(image, question)
      });
    });
  }

  loadAgentControls() {
    return import('./components/AgentControls.js').then(module => {
      this.agentControls = new module.AgentControls({
        container: document.getElementById('agentControls'),
        language: this.language,
        onStartTask: (instruction) => this.startAgentTask(instruction),
        onApprove: () => this.approveAgentAction(),
        onSkip: () => this.skipAgentAction(),
        onStop: () => this.stopAgent(),
        onDryRunToggle: (enabled) => this.toggleDryRun(enabled),
        onFindElement: (query) => this.findElement(query),
        onClearLog: () => this.clearActionLogs(),
        maxSteps: this.settings?.maxAgentSteps || 20
      });
      this.loadActionLogs();
    });
  }

  async loadActionLogs() {
    try {
      const response = await chrome.runtime.sendMessage({ type: MessageType.GET_ACTION_LOGS });
      if (response?.logs) {
        this.actionLogs = response.logs;
        this.agentControls?.setLogEntries(response.logs);
      }
    } catch {
      // logs stay empty when storage is unavailable
    }
  }

  async clearActionLogs() {
    await chrome.runtime.sendMessage({ type: MessageType.CLEAR_ACTION_LOGS });
    this.actionLogs = [];
  }

  loadSkillsManager() {
    return import('./components/SkillsManager.js').then(module => {
      this.skillsManager = new module.SkillsManager({
        container: document.getElementById('skillsManager'),
        language: this.language,
        onRunSkill: (skill) => this.runSkill(skill)
      });
      this.loadSkills();
    });
  }

  loadSettingsPanel() {
    return import('./components/SettingsPanel.js').then(module => {
      this.settingsPanel = new module.SettingsPanel({
        container: document.getElementById('settingsPanel'),
        language: this.language,
        settings: this.settings,
        credentials: this.credentials,
        blockedSites: this.blockedSites,
        onSaveSettings: (settings) => this.saveSettings(settings),
        onSaveBlockedSites: (sites) => this.saveBlockedSites(sites),
        onClearCredential: (kind) => this.clearCredential(kind),
        onValidateApiKey: (key) => this.validateApiKey(key)
      });

      return this.loadProfileEditor();
    });
  }

  loadProfileEditor() {
    return import('./components/ProfileEditor.js').then(module => {
      const container = document.getElementById('profileEditorContainer');
      if (!container) return;

      this.profileEditor = new module.ProfileEditor({
        container,
        language: this.language,
        profile: this.profile,
        onSaveProfile: (profile) => this.saveProfile(profile),
        onFillForm: (profile) => this.fillFormWithProfile(profile)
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
      case MessageType.SUMMARY_RESULT:
        this.handleSummaryResult(message.data);
        break;
      case MessageType.CHAT_STREAM_CHUNK:
        this.chatInterface?.appendStreamChunk(message.text);
        break;
      case MessageType.CHAT_COMPLETE:
        this.chatInterface?.completeStream(message.message);
        this.chatInterface?.setLoading(false);
        this.persistChatMessage(message.message);
        break;
      case MessageType.CHAT_ERROR:
        this.chatInterface?.showErrorWithRetry(message.error, () => {
          if (this.lastChatQuestion) {
            this.sendChatMessage(this.lastChatQuestion);
          }
        });
        this.chatInterface?.setLoading(false);
        showToast(message.error, 'error');
        break;
      case MessageType.ACTION_PROPOSAL:
        this.agentControls?.setState('awaiting_approval', message.proposal);
        this.showStopButton();
        break;
      case MessageType.STEP_COMPLETE:
        this.agentControls?.addLogEntry(message.logEntry);
        break;
      case MessageType.AGENT_COMPLETE:
        this.agentControls?.setState('completed', message.summary);
        this.hideStopButton();
        break;
      case MessageType.AGENT_ERROR:
        this.agentControls?.setState('failed', message.error);
        this.hideStopButton();
        showToast(message.error, 'error');
        break;
      case MessageType.VISUAL_QA_RESULT: {
        const pending = message.requestId ? this.pendingVisualQA.get(message.requestId) : null;
        if (pending) {
          pending.resolve(message.answer);
          this.pendingVisualQA.delete(message.requestId);
        }
        this.screenshotCapture?.showAnswer(message.answer);
        break;
      }
      case MessageType.VISUAL_QA_ERROR: {
        const pending = message.requestId ? this.pendingVisualQA.get(message.requestId) : null;
        if (pending) {
          pending.reject(new Error(message.error));
          this.pendingVisualQA.delete(message.requestId);
        }
        showToast(message.error, 'error');
        break;
      }
      case MessageType.SCREENSHOT_DATA: {
        const pending = message.requestId ? this.pendingScreenshot.get(message.requestId) : null;
        if (pending) {
          if (message.error) {
            pending.reject(new Error(message.error));
          } else if (message.dataUrl) {
            pending.resolve(message.dataUrl);
          }
          this.pendingScreenshot.delete(message.requestId);
        }
        break;
      }
      case MessageType.FORM_FILLED: {
        if (this.pendingFormFill) {
          this.pendingFormFill({
            success: !message.error,
            filled: message.filled || [],
            skipped: message.skipped || [],
            error: message.error || null
          });
        }
        if (message.error) {
          showToast(message.error, 'error');
        } else {
          showToast(`Filled ${message.filled?.length || 0} field(s)`, 'success');
        }
        break;
      }
      case MessageType.MODEL_STATUS:
        this.handleModelStatus(message.status);
        break;
      case MessageType.ELEMENT_FOUND:
        this.agentControls?.showFoundElement(message.element || { id: message.targetId }, message.reason);
        showToast(`Found element #${message.targetId}`, 'success');
        if (this.pendingFind) {
          this.pendingFind();
          this.pendingFind = null;
        }
        break;
      case MessageType.ELEMENT_NOT_FOUND:
        this.agentControls?.showElementNotFound(message.error || 'Element not found');
        if (this.pendingFind) {
          this.pendingFind();
          this.pendingFind = null;
        }
        break;
      case MessageType.ACTION_MAP_READY:
        showToast(`Found ${message.count} interactive elements`, 'info');
        break;
      case MessageType.AGENT_STATUS:
        this.agentControls?.setState(message.status);
        if (message.maxSteps) this.agentControls?.setMaxSteps(message.maxSteps);
        this.updateStopButton(message.status);
        break;
      case MessageType.ERROR:
        showToast(message.message, 'error');
        break;
    }
  }

  handleModelStatus(status) {
    const previous = this.modelStatus;
    this.modelStatus = status;
    this.updateModelIndicator();

    if (!previous) return;

    if (status.quotaExhausted && !previous.quotaExhausted) {
      showToast('Free-tier quota reached. Falling back to a lighter model.', 'warning');
    }

    if (status.rateLimitedUntil && !previous.rateLimitedUntil) {
      showToast('Rate limited by the AI provider. Retrying automatically.', 'warning');
    }
  }

  updateModelIndicator() {
    if (!this.modelStatus) return;
    const status = this.modelStatus;
    let label = status.current || 'Flash-Lite';
    let className = 'badge-info';

    if (status.quotaExhausted) {
      label = 'Quota reached';
      className = 'badge-danger';
    } else if (status.rateLimitedUntil && Date.now() < status.rateLimitedUntil) {
      const seconds = Math.ceil((status.rateLimitedUntil - Date.now()) / 1000);
      label = `Rate limited (${seconds}s)`;
      className = 'badge-warning';
    }

    let indicator = document.getElementById('modelIndicator');
    if (!indicator) {
      indicator = document.createElement('span');
      indicator.id = 'modelIndicator';
      indicator.className = 'badge';
      const headerActions = document.querySelector('.header-actions');
      if (headerActions) {
        headerActions.insertBefore(indicator, headerActions.firstChild);
      }
    }
    indicator.className = `badge ${className}`;
    indicator.textContent = label;
    indicator.title = status.lastFailure ? `Last error: ${status.lastFailure}` : 'Active AI model';
  }

  async checkAgentState() {
    const state = await chrome.runtime.sendMessage({ type: MessageType.GET_AGENT_STATE });
    if (state && state.status && state.status !== 'idle') {
      this.agentState = state;
      this.updateStopButton(state.status);
      if (state.dryRun && this.agentControls) {
        this.agentControls.dryRun = true;
      }
      if (state.maxSteps) this.agentControls?.setMaxSteps(state.maxSteps);
      if (state.status === 'awaiting_approval' && state.pendingProposal) {
        this.agentControls?.showProposal({ ...state.pendingProposal, step: (state.stepCount || 0) + 1 });
      }
      this.agentControls?.setState(state.status);
    }
  }

  async summarizeCurrentPage() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      chrome.runtime.sendMessage({ type: MessageType.SUMMARIZE_PAGE, url: tab.url, tabId: tab.id });
    } else {
      showToast('No active tab to summarize', 'error');
    }
  }

  async summarizeYouTube(url) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      chrome.runtime.sendMessage({ type: MessageType.SUMMARIZE_YOUTUBE, url, tabId: tab.id });
    }
  }

  async sendChatMessage(question) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;

    this.lastChatQuestion = question;
    const history = this.chatStore.recent(10);
    await this.persistChatMessage({ role: 'user', content: question });

    chrome.runtime.sendMessage({ 
      type: MessageType.PAGE_CHAT, 
      question, 
      history,
      tabId: tab.id
    });
  }

  async persistChatMessage(message) {
    if (!message) return;
    this.chatHistory = await this.chatStore.add(message);
  }

  async captureScreenshot(options) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error('No active tab found');

    const requestId = crypto.randomUUID();

    return new Promise((resolve, reject) => {
      this.pendingScreenshot.set(requestId, { resolve, reject });

      chrome.runtime.sendMessage({
        type: MessageType.CAPTURE_SCREENSHOT,
        region: Boolean(options?.region),
        tabId: tab.id,
        requestId
      }).catch(() => {
        this.pendingScreenshot.delete(requestId);
        reject(new Error('Could not reach the extension background'));
      });

      setTimeout(() => {
        const pending = this.pendingScreenshot.get(requestId);
        if (pending) {
          this.pendingScreenshot.delete(requestId);
          pending.reject(new Error('Screenshot timed out'));
        }
      }, 30000);
    });
  }

  async askVisualQuestion(image, question) {
    const requestId = crypto.randomUUID();

    return new Promise((resolve, reject) => {
      this.pendingVisualQA.set(requestId, { resolve, reject });

      chrome.runtime.sendMessage({
        type: MessageType.VISUAL_QA,
        image,
        question,
        requestId
      }).then(response => {
        if (response?.error) {
          const pending = this.pendingVisualQA.get(requestId);
          if (pending) {
            this.pendingVisualQA.delete(requestId);
            pending.reject(new Error(response.error));
          }
        }
      }).catch(() => {
        const pending = this.pendingVisualQA.get(requestId);
        if (pending) {
          this.pendingVisualQA.delete(requestId);
          pending.reject(new Error('Could not reach the extension background'));
        }
      });

      setTimeout(() => {
        const pending = this.pendingVisualQA.get(requestId);
        if (pending) {
          this.pendingVisualQA.delete(requestId);
          pending.reject(new Error('Visual QA timed out'));
        }
      }, 60000);
    });
  }

  async findElement(query) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) {
      this.agentControls?.showElementNotFound('No active tab found');
      return;
    }

    return new Promise((resolve) => {
      this.pendingFind = resolve;

      chrome.runtime.sendMessage({
        type: MessageType.FIND_ELEMENT,
        query,
        tabId: tab.id
      });

      setTimeout(() => {
        if (this.pendingFind) {
          this.pendingFind();
          this.pendingFind = null;
        }
      }, 60000);
    });
  }

  async startAgentTask(instruction) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      this.agentControls?.setState('scanning');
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
    this.agentControls?.setState('stopped', 'Stopped by user');
  }

  async toggleDryRun(enabled) {
    await chrome.runtime.sendMessage({ type: MessageType.TOGGLE_DRY_RUN, enabled });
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
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      chrome.runtime.sendMessage({ type: 'RUN_SKILL', skill, tabId: tab.id });
    }
  }

  async saveSettings(settings) {
    const response = await chrome.runtime.sendMessage({ type: MessageType.SAVE_SETTINGS, settings });
    if (response?.success === false) {
      showToast(response.error || 'Settings could not be saved', 'error');
      return response;
    }

    this.settings = { ...this.settings, ...settings };
    this.applyTheme();
    showToast('Settings saved', 'success');
    return response;
  }

  async saveBlockedSites(sites) {
    const response = await chrome.runtime.sendMessage({ type: MessageType.SAVE_BLOCKED_SITES, sites });
    if (response?.success === false) {
      showToast(response.error || 'Could not save the blocked sites', 'error');
      return response;
    }
    this.blockedSites = response.sites || sites;
    return response;
  }

  async clearCredential(kind) {
    const response = await chrome.runtime.sendMessage({ type: MessageType.CLEAR_CREDENTIAL, kind });
    if (response?.success === false) {
      showToast(response.error || 'Could not remove the key', 'error');
      return response;
    }
    showToast('Key removed', 'success');
    return response;
  }

  async saveProfile(profile) {
    const response = await chrome.runtime.sendMessage({ type: MessageType.SAVE_PROFILE, profile });
    if (response?.success === false) {
      showToast(response.error || 'Profile could not be saved', 'error');
      return response;
    }

    this.profile = response.profile || profile;
    if (this.profileEditor) this.profileEditor.profile = this.profile;
    showToast('Profile saved', 'success');
    return response;
  }

  async fillFormWithProfile(profile) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) {
      return { success: false, error: 'No active tab to fill' };
    }

    await chrome.runtime.sendMessage({
      type: MessageType.FILL_FORM_WITH_PROFILE,
      profile,
      tabId: tab.id
    });

    return new Promise((resolve) => {
      const timeout = setTimeout(() => resolve({ success: false, error: 'The page did not respond' }), 15000);
      this.pendingFormFill = (result) => {
        clearTimeout(timeout);
        this.pendingFormFill = null;
        resolve(result);
      };
    });
  }

  async validateApiKey(key) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: MessageType.VALIDATE_API_KEY, key }, (response) => {
        resolve(response?.valid);
      });
    });
  }

  handleSummaryResult(data) {
    this.currentSummary = data;
    this.summarizeView?.renderSummary(data);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new SahayakApp();
});