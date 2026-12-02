import { STORAGE_KEYS, DEFAULT_PREFERENCES, DEFAULT_PROFILE } from '../shared/constants.js';

const DEFAULT_GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const DEFAULT_GROQ_API_KEY = process.env.GROQ_API_KEY || '';

class StorageManager {
  async getLocal(key) {
    return new Promise((resolve) => {
      chrome.storage.local.get([key], (result) => {
        resolve(result[key]);
      });
    });
  }

  async setLocal(key, value) {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [key]: value }, () => {
        resolve();
      });
    });
  }

  async removeLocal(key) {
    return new Promise((resolve) => {
      chrome.storage.local.remove([key], () => {
        resolve();
      });
    });
  }

  async getSession(key) {
    return new Promise((resolve) => {
      chrome.storage.session.get([key], (result) => {
        resolve(result[key]);
      });
    });
  }

  async setSession(key, value) {
    return new Promise((resolve) => {
      chrome.storage.session.set({ [key]: value }, () => {
        resolve();
      });
    });
  }

  async removeSession(key) {
    return new Promise((resolve) => {
      chrome.storage.session.remove([key], () => {
        resolve();
      });
    });
  }

  async getCredentials() {
    const stored = await this.getLocal(STORAGE_KEYS.CREDENTIALS);
    return (
      stored || {
        geminiApiKey: DEFAULT_GEMINI_API_KEY,
        groqApiKey: DEFAULT_GROQ_API_KEY
      }
    );
  }

  async saveCredentials(credentials) {
    await this.setLocal(STORAGE_KEYS.CREDENTIALS, credentials);
  }

  async getPreferences() {
    const prefs = await this.getLocal(STORAGE_KEYS.PREFERENCES);
    return { ...DEFAULT_PREFERENCES, ...prefs };
  }

  async savePreferences(preferences) {
    const current = await this.getPreferences();
    await this.setLocal(STORAGE_KEYS.PREFERENCES, { ...current, ...preferences });
  }

  async getProfile() {
    const profile = await this.getLocal(STORAGE_KEYS.PROFILE);
    return { ...DEFAULT_PROFILE, ...profile };
  }

  async saveProfile(profile) {
    await this.setLocal(STORAGE_KEYS.PROFILE, profile);
  }

  async getSkills() {
    return (await this.getLocal(STORAGE_KEYS.SKILLS)) || [];
  }

  async saveSkills(skills) {
    await this.setLocal(STORAGE_KEYS.SKILLS, skills);
  }

  async getActionLogs() {
    return (await this.getLocal(STORAGE_KEYS.ACTION_LOGS)) || [];
  }

  async saveActionLogs(logs) {
    const trimmed = logs.slice(-100);
    await this.setLocal(STORAGE_KEYS.ACTION_LOGS, trimmed);
  }

  async addActionLog(entry) {
    const logs = await this.getActionLogs();
    logs.push(entry);
    await this.saveActionLogs(logs);
  }

  async clearActionLogs() {
    await this.setLocal(STORAGE_KEYS.ACTION_LOGS, []);
  }

  async getAgentState() {
    return this.getSession(STORAGE_KEYS.AGENT_STATE);
  }

  async saveAgentState(state) {
    await this.setSession(STORAGE_KEYS.AGENT_STATE, state);
  }

  async clearAgentState() {
    await this.removeSession(STORAGE_KEYS.AGENT_STATE);
    await this.removeSession(STORAGE_KEYS.CURRENT_ACTION_MAP);
    await this.removeSession(STORAGE_KEYS.PENDING_PROPOSAL);
  }

  async getCurrentActionMap() {
    return this.getSession(STORAGE_KEYS.CURRENT_ACTION_MAP);
  }

  async saveCurrentActionMap(map) {
    await this.setSession(STORAGE_KEYS.CURRENT_ACTION_MAP, map);
  }

  async getPendingProposal() {
    return this.getSession(STORAGE_KEYS.PENDING_PROPOSAL);
  }

  async savePendingProposal(proposal) {
    await this.setSession(STORAGE_KEYS.PENDING_PROPOSAL, proposal);
  }

  async getChatHistory() {
    return (await this.getSession(STORAGE_KEYS.CHAT_HISTORY)) || [];
  }

  async saveChatHistory(history) {
    const trimmed = history.slice(-20);
    await this.setSession(STORAGE_KEYS.CHAT_HISTORY, trimmed);
  }

  async getCurrentPageContext() {
    return this.getSession(STORAGE_KEYS.CURRENT_PAGE_CONTEXT);
  }

  async saveCurrentPageContext(context) {
    await this.setSession(STORAGE_KEYS.CURRENT_PAGE_CONTEXT, context);
  }

  async getLastSelection() {
    return this.getSession(STORAGE_KEYS.LAST_SELECTION);
  }

  async saveLastSelection(selection) {
    await this.setSession(STORAGE_KEYS.LAST_SELECTION, selection);
  }
}

export const storageManager = new StorageManager();