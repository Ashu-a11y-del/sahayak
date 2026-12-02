import { MessageType } from '../shared/types.js';
import { MAX_PAGE_CONTEXT_CHARS, YOUTUBE_URL_REGEX } from '../shared/constants.js';
import { Readability } from '../lib/readability.js';

let lastSelection = '';
let selectionTimer = null;

function getSelectionText() {
  const selection = window.getSelection();
  return selection ? selection.toString().trim() : '';
}

function captureSelection() {
  const text = getSelectionText();
  if (!text || text === lastSelection) return;

  lastSelection = text;
  try {
    const pending = chrome.runtime.sendMessage({
      type: MessageType.SELECTION_CAPTURED,
      text,
      url: window.location.href
    });
    if (pending && typeof pending.catch === 'function') pending.catch(() => {});
  } catch {
    // extension context was invalidated
  }
}

function extractWithReadability(url) {
  try {
    const clone = /** @type {Document} */ (document.cloneNode(true));
    const reader = new Readability(clone, {
      charThreshold: 100,
      classesToPreserve: ['code', 'pre']
    });
    const article = reader.parse();
    if (!article) return null;

    return {
      title: article.title || document.title,
      textContent: article.textContent || '',
      html: article.content || '',
      excerpt: article.excerpt || '',
      byline: article.byline || '',
      url
    };
  } catch {
    return null;
  }
}

function extractVisibleText() {
  if (!document.body) return '';

  const hiddenParents = new Set();
  const isHidden = (parent) => {
    if (hiddenParents.has(parent)) return true;

    let hidden = false;
    try {
      const style = window.getComputedStyle(parent);
      hidden = style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0';
    } catch {
      hidden = false;
    }

    if (hidden) hiddenParents.add(parent);
    return hidden;
  };

  const walker = document.createTreeWalker(
    document.body,
    NodeFilter.SHOW_TEXT,
    {
      acceptNode: node => {
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'IFRAME', 'SVG'].includes(parent.tagName)) {
          return NodeFilter.FILTER_REJECT;
        }
        if (isHidden(parent)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    }
  );

  const texts = [];
  let node;
  while ((node = walker.nextNode())) {
    const text = (node.textContent || '').trim();
    if (text.length > 20) {
      texts.push(text);
    }
  }

  return texts.join('\n\n').slice(0, MAX_PAGE_CONTEXT_CHARS);
}

function getPageSafetyInfo() {
  const passwordFields = document.querySelectorAll('input[type="password"]');
  const cardFields = document.querySelectorAll(
    'input[autocomplete*="cc-" i], input[name*="card" i], input[name*="cvv" i], input[name*="cvc" i]'
  );

  return {
    hasPasswordField: passwordFields.length > 0,
    hasCardField: cardFields.length > 0,
    passwordFieldCount: passwordFields.length
  };
}

function getVideoId(url) {
  const match = String(url || '').match(YOUTUBE_URL_REGEX);
  return match ? match[1] : null;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const { type } = message;

  switch (type) {
    case MessageType.EXTRACT_ARTICLE: {
      (async () => {
        const article = extractWithReadability(window.location.href);
        if (article && article.textContent.length > 100) {
          sendResponse({ content: article });
          return;
        }

        const text = extractVisibleText();
        sendResponse({
          content: {
            title: document.title,
            textContent: text,
            html: '',
            excerpt: '',
            byline: '',
            url: window.location.href
          }
        });
      })();
      return true;
    }

    case MessageType.GET_PAGE_CONTEXT: {
      const text = extractVisibleText();
      const url = window.location.href;
      sendResponse({
        text,
        metadata: {
          title: document.title,
          url,
          videoId: getVideoId(url)
        }
      });
      return true;
    }

    case MessageType.GET_SELECTION: {
      sendResponse({ text: getSelectionText() || lastSelection, url: window.location.href });
      return true;
    }

    case MessageType.GET_PAGE_SAFETY: {
      sendResponse(getPageSafetyInfo());
      return true;
    }
  }
});

document.addEventListener('selectionchange', () => {
  if (selectionTimer) clearTimeout(selectionTimer);
  selectionTimer = setTimeout(captureSelection, 250);
});

console.log('Sahayak page reader loaded');
