import { MessageType } from '../shared/types.js';

export class ContextMenuManager {
  constructor() {
    this.initialized = false;
  }

  async initialize() {
    if (this.initialized) return;
    
    chrome.contextMenus.removeAll(() => {
      chrome.contextMenus.create({
        id: 'sahayak-explain',
        title: 'Explain with Sahayak',
        contexts: ['selection']
      });
      chrome.contextMenus.create({
        id: 'sahayak-translate',
        title: 'Translate with Sahayak',
        contexts: ['selection']
      });
      chrome.contextMenus.create({
        id: 'sahayak-draft-reply',
        title: 'Draft Reply with Sahayak',
        contexts: ['selection']
      });
      this.initialized = true;
    });
  }

  setupListener(handleMessage) {
    chrome.contextMenus.onClicked.addListener((info, tab) => {
      if (!info.selectionText) return;
      
      let action;
      switch (info.menuItemId) {
        case 'sahayak-explain':
          action = MessageType.EXPLAIN_SELECTION;
          break;
        case 'sahayak-translate':
          action = MessageType.TRANSLATE_SELECTION;
          break;
        case 'sahayak-draft-reply':
          action = MessageType.DRAFT_REPLY;
          break;
        default:
          return;
      }

      chrome.sidePanel.open({ tabId: tab.id });
      handleMessage({ type: action, text: info.selectionText, tabId: tab.id });
    });
  }
}

export const contextMenuManager = new ContextMenuManager();