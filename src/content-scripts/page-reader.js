import { MessageType } from '../shared/types.js';
import { MAX_PAGE_CONTEXT_CHARS } from '../shared/constants.js';

let readabilityScript = null;

async function loadReadability() {
  if (readabilityScript) return readabilityScript;
  
  try {
    const response = await fetch(chrome.runtime.getURL('lib/readability.js'));
    readabilityScript = await response.text();
    return readabilityScript;
  } catch {
    return null;
  }
}

function extractWithReadability(html, url) {
  try {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const script = document.createElement('script');
    script.textContent = readabilityScript;
    doc.head.appendChild(script);
    
    const reader = new doc.defaultView.Readability(doc, {
      charThreshold: 100,
      classesToPreserve: ['code', 'pre']
    });
    const article = reader.parse();
    
    return {
      title: article?.title || document.title,
      textContent: article?.textContent || '',
      html: article?.html || '',
      url
    };
  } catch {
    return null;
  }
}

function extractVisibleText() {
  const walker = document.createTreeWalker(
    document.body,
    NodeFilter.SHOW_TEXT,
    {
      acceptNode: (node) => {
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        const style = window.getComputedStyle(parent);
        if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
          return NodeFilter.FILTER_REJECT;
        }
        if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'IFRAME'].includes(parent.tagName)) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    }
  );

  const texts = [];
  let node;
  while (node = walker.nextNode()) {
    const text = node.textContent.trim();
    if (text.length > 20) {
      texts.push(text);
    }
  }
  return texts.join('\n\n').slice(0, MAX_PAGE_CONTEXT_CHARS);
}

function getSelectionText() {
  return window.getSelection()?.toString() || '';
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const { type } = message;
  
  switch (type) {
    case MessageType.EXTRACT_ARTICLE: {
      (async () => {
        await loadReadability();
        const html = document.documentElement.outerHTML;
        const result = extractWithReadability(html, window.location.href);
        if (result?.textContent?.length > 100) {
          sendResponse({ content: result });
        } else {
          const text = extractVisibleText();
          sendResponse({ content: { title: document.title, textContent: text, html: '', url: window.location.href } });
        }
      })();
      return true;
    }
    
    case MessageType.GET_PAGE_CONTEXT: {
      const text = extractVisibleText();
      sendResponse({ text, metadata: { title: document.title, url: window.location.href } });
      return true;
    }
  }
});

let lastSelection = '';
document.addEventListener('selectionchange', () => {
  const text = getSelectionText();
  if (text !== lastSelection && text.length > 0) {
    lastSelection = text;
  }
});

console.log('Sahayak page reader loaded');