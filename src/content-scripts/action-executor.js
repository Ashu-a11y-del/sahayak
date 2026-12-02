import { MessageType } from '../shared/types.js';
import { executeActionInPage } from '../lib/action-executor.js';

const SETTLE_DELAY_MS = 400;

let aborted = false;

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function runAction(action, target) {
  if (aborted) {
    return { success: false, error: 'The agent was stopped' };
  }

  try {
    return await executeActionInPage({
      doc: document,
      action,
      target,
      settle: () => delay(SETTLE_DELAY_MS)
    });
  } catch (error) {
    return {
      success: false,
      action: action?.action || null,
      targetId: action?.targetId ?? null,
      error: error?.message || String(error)
    };
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const { type } = message;

  if (type === MessageType.ABORT_AGENT) {
    aborted = true;
    sendResponse({ success: true });
    return;
  }

  if (type === MessageType.EXECUTE_ACTION) {
    aborted = false;
    runAction(message.action, message.target).then(sendResponse);
    return true;
  }
});

console.log('Sahayak action executor loaded');
