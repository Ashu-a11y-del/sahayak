import { MessageType } from '../shared/types.js';
import { TRANSLATION_LANGUAGES } from '../shared/constants.js';

const TRANSLATE_MENU_PREFIX = 'sahayak-translate-';

export class ContextMenuManager {
  constructor() {
    this.initialized = false;
  }

  async initialize() {
    if (this.initialized) return;

    await new Promise(resolve => chrome.contextMenus.removeAll(() => resolve()));

    chrome.contextMenus.create({
      id: 'sahayak-explain',
      title: 'Explain with Sahayak',
      contexts: ['selection']
    });

    chrome.contextMenus.create({
      id: TRANSLATE_MENU_PREFIX,
      title: 'Translate with Sahayak',
      contexts: ['selection']
    });

    for (const language of TRANSLATION_LANGUAGES) {
      chrome.contextMenus.create({
        id: `${TRANSLATE_MENU_PREFIX}${language.id}`,
        parentId: TRANSLATE_MENU_PREFIX,
        title: language.label,
        contexts: ['selection']
      });
    }

    chrome.contextMenus.create({
      id: 'sahayak-draft-reply',
      title: 'Draft Reply with Sahayak',
      contexts: ['selection']
    });

    this.initialized = true;
  }

  resolveAction(menuItemId) {
    if (menuItemId === 'sahayak-explain') {
      return { type: MessageType.EXPLAIN_SELECTION };
    }
    if (menuItemId === 'sahayak-draft-reply') {
      return { type: MessageType.DRAFT_REPLY };
    }
    if (menuItemId.startsWith(TRANSLATE_MENU_PREFIX)) {
      return {
        type: MessageType.TRANSLATE_SELECTION,
        targetLang: menuItemId.slice(TRANSLATE_MENU_PREFIX.length)
      };
    }
    return null;
  }

  setupListener(handleMessage) {
    chrome.contextMenus.onClicked.addListener((info, tab) => {
      if (!info.selectionText || !tab?.id) return;

      const action = this.resolveAction(info.menuItemId);
      if (!action) return;

      const opening = chrome.sidePanel.open({ tabId: tab.id });
      if (opening && typeof opening.catch === 'function') {
        opening.catch(() => {});
      }

      handleMessage(
        { type: action.type, text: info.selectionText, targetLang: action.targetLang, tabId: tab.id },
        { tab },
        () => {}
      );
    });
  }
}

export const contextMenuManager = new ContextMenuManager();
