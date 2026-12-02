const CONTENT_SCRIPT_FILES = {
  scanner: ['content-scripts/element-scanner.js'],
  reader: ['content-scripts/page-reader.js'],
  executor: ['content-scripts/action-executor.js'],
  filler: ['content-scripts/form-filler.js']
};

/**
 * Sends a message to a tab and, when the content script is not present yet
 * (page opened before the extension was installed or updated), injects it once
 * and retries.
 */
export async function sendToTab(tabId, message, options = {}) {
  const { inject = null } = options;

  try {
    return await chrome.tabs.sendMessage(tabId, message);
  } catch (error) {
    const files = CONTENT_SCRIPT_FILES[inject];
    if (!files) throw error;

    try {
      await chrome.scripting.executeScript({ target: { tabId }, files });
    } catch {
      throw error;
    }

    return chrome.tabs.sendMessage(tabId, message);
  }
}
