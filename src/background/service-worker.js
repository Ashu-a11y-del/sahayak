import { storageManager } from './storage-manager.js';
import { contextMenuManager } from './context-menu-manager.js';
import { agentController } from './agent-controller.js';
import { safetyGuard } from './safety-guard.js';
import { MessageType } from '../shared/types.js';
import { YOUTUBE_URL_REGEX } from '../shared/constants.js';

console.log('Sahayak background service worker started');

async function initialize() {
  await contextMenuManager.initialize();
  contextMenuManager.setupListener(handleMessage);
}

async function handleMessage(message, sender, sendResponse) {
  const { type } = message;
  const tabId = sender.tab?.id || message.tabId;

  try {
    switch (type) {
      case MessageType.GET_SETTINGS: {
        const [prefs, profile] = await Promise.all([
          storageManager.getPreferences(),
          storageManager.getProfile()
        ]);
        sendResponse({ type: MessageType.SETTINGS, settings: { preferences: prefs, profile } });
        break;
      }

      case MessageType.SAVE_SETTINGS: {
        await storageManager.savePreferences(message.settings);
        sendResponse({ success: true });
        break;
      }

      case 'CHECK_PAGE_SAFETY': {
        const result = safetyGuard.isPageBlocked(message.url);
        sendResponse(result);
        break;
      }

      case MessageType.START_AGENT_TASK: {
        await agentController.startTask({ id: crypto.randomUUID(), instruction: message.instruction }, tabId);
        sendResponse({ success: true });
        break;
      }

      case MessageType.USER_DECISION: {
        if (message.decision === 'approve') {
          await agentController.approve();
        } else if (message.decision === 'skip') {
          await agentController.skip();
        } else if (message.decision === 'stop') {
          await agentController.stop();
        }
        sendResponse({ success: true });
        break;
      }

      case MessageType.GET_PROFILE: {
        const profile = await storageManager.getProfile();
        sendResponse({ type: MessageType.PROFILE, profile });
        break;
      }

      case MessageType.SAVE_PROFILE: {
        await storageManager.saveProfile(message.profile);
        sendResponse({ success: true });
        break;
      }

      case MessageType.SAVE_SKILL: {
        const skills = await storageManager.getSkills();
        skills.push(message.skill);
        await storageManager.saveSkills(skills);
        sendResponse({ success: true });
        break;
      }

      case MessageType.DELETE_SKILL: {
        const skills = await storageManager.getSkills();
        const filtered = skills.filter(s => s.id !== message.id);
        await storageManager.saveSkills(filtered);
        sendResponse({ success: true });
        break;
      }

      case MessageType.GET_ACTION_LOGS: {
        const logs = await storageManager.getActionLogs();
        sendResponse({ type: MessageType.ACTION_LOGS, logs });
        break;
      }

      case MessageType.CLEAR_ACTION_LOGS: {
        await storageManager.clearActionLogs();
        sendResponse({ success: true });
        break;
      }

      case 'GET_SKILLS': {
        const skills = await storageManager.getSkills();
        sendResponse({ skills });
        break;
      }

      case 'SAVE_SKILL': {
        const skills = await storageManager.getSkills();
        skills.push(message.skill);
        await storageManager.saveSkills(skills);
        sendResponse({ success: true });
        break;
      }

      case 'UPDATE_SKILL': {
        const skills = await storageManager.getSkills();
        const index = skills.findIndex(s => s.id === message.skill.id);
        if (index >= 0) {
          skills[index] = message.skill;
          await storageManager.saveSkills(skills);
        }
        sendResponse({ success: true });
        break;
      }

      case 'DELETE_SKILL': {
        const skills = await storageManager.getSkills();
        const filtered = skills.filter(s => s.id !== message.id);
        await storageManager.saveSkills(filtered);
        sendResponse({ success: true });
        break;
      }

      case 'RUN_SKILL': {
        sendResponse({ success: true });
        break;
      }

      case 'GET_AGENT_STATE': {
        const state = agentController.getState();
        sendResponse(state);
        break;
      }

      case 'TOGGLE_DRY_RUN': {
        await agentController.setDryRun(message.enabled);
        sendResponse({ success: true });
        break;
      }

      case 'CLEAR_ALL_DATA': {
        await storageManager.clearActionLogs();
        await storageManager.saveSkills([]);
        await storageManager.saveProfile({});
        await storageManager.savePreferences({});
        sendResponse({ success: true });
        break;
      }

      default:
        sendResponse({ error: 'Unknown message type' });
    }
  } catch (error) {
    console.error('Message handler error:', error);
    sendResponse({ error: error.message });
  }
  return true;
}

chrome.runtime.onMessage.addListener(handleMessage);
chrome.runtime.onInstalled.addListener(() => {
  initialize();
});

initialize();