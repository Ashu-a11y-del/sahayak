import { storageManager } from './storage-manager.js';
import { apiClient } from './api-client.js';
import { contextMenuManager } from './context-menu-manager.js';
import { agentController } from './agent-controller.js';
import { safetyGuard } from './safety-guard.js';
import { MessageType } from '../shared/types.js';
import { SummarySchema, VisualQAResponseSchema, ElementSelectionSchema, validateTargetExists } from '../lib/schema-validator.js';
import { createUserMessage } from '../lib/error-handler.js';
import { resizeImage, cropImage } from '../lib/image-utils.js';
import { buildVisualQAPrompt } from '../shared/prompts/visual-qa.js';
import { buildFindElementPrompt } from '../shared/prompts/agent-loop.js';
import { buildSummaryPrompt, buildYouTubeSummaryPrompt } from '../shared/prompts/summarization.js';
import { buildYouTubeChapterUrl, formatTimestamp } from '../lib/timestamp-parser.js';
import { buildChatPrompt, parseGroundedAnswer } from '../shared/prompts/chat.js';
import {
  buildExplainPrompt,
  buildTranslatePrompt,
  buildDraftReplyPrompt,
  buildSkillPrompt,
  resolveTranslationLanguage
} from '../shared/prompts/system-prompts.js';
import { createGroundedStreamParser } from '../lib/stream-parser.js';
import { YOUTUBE_URL_REGEX } from '../shared/constants.js';
import { z } from 'zod';

console.log('Sahayak background service worker started');

function sendToPanel(payload) {
  try {
    const result = chrome.runtime.sendMessage(payload);
    if (result && typeof result.catch === 'function') {
      result.catch(() => {});
    }
  } catch {
    // no side panel is listening
  }
}

async function initialize() {
  await contextMenuManager.initialize();
  contextMenuManager.setupListener(handleMessage);
  setupSidePanelTriggers();
  await agentController.ensureRestored();
}

function setupSidePanelTriggers() {
  if (chrome.sidePanel?.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  }

  if (chrome.action?.onClicked) {
    chrome.action.onClicked.addListener(async tab => {
      if (!tab?.id) return;
      try {
        await chrome.sidePanel.open({ tabId: tab.id });
      } catch {
        // browser blocked the request (needs a user gesture)
      }
    });
  }

  if (chrome.commands?.onCommand) {
    chrome.commands.onCommand.addListener(async command => {
      if (command !== 'open-side-panel') return;
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        await chrome.sidePanel.open({ tabId: tab?.id });
      } catch {
        // browser blocked the request (needs a user gesture)
      }
    });
  }
}

async function handleMessage(message, sender, sendResponse) {
  const { type } = message;
  const tabId = sender.tab?.id || message.tabId;
  const respond = (payload) => {
    if (typeof sendResponse === 'function') {
      try {
        sendResponse(payload);
      } catch {
        // the sender closed the channel; nothing to do
      }
    }
  };

  try {
    switch (type) {
      case MessageType.GET_SETTINGS: {
        const [prefs, creds, profile] = await Promise.all([
          storageManager.getPreferences(),
          storageManager.getCredentials(),
          storageManager.getProfile()
        ]);
        respond({ type: MessageType.SETTINGS, settings: { preferences: prefs, credentials: { hasGeminiKey: !!creds.geminiApiKey, hasGroqKey: !!creds.groqApiKey }, profile } });
        break;
      }

      case MessageType.SAVE_SETTINGS: {
        await storageManager.savePreferences(message.settings);
        respond({ success: true });
        break;
      }

      case MessageType.VALIDATE_API_KEY: {
        const valid = await validateApiKey(message.key);
        respond({ type: MessageType.API_KEY_VALID, valid });
        break;
      }

      case MessageType.SUMMARIZE_PAGE: {
        handleSummarizePage(tabId, message.url);
        respond({ success: true });
        break;
      }

      case MessageType.SUMMARIZE_YOUTUBE: {
        handleSummarizeYouTube(tabId, message.url, message.title);
        respond({ success: true });
        break;
      }

      case MessageType.PAGE_CHAT: {
        handlePageChat(tabId, message.question, message.history);
        respond({ success: true });
        break;
      }

      case MessageType.EXPLAIN_SELECTION: {
        handleExplainSelection(tabId, message.text);
        respond({ success: true });
        break;
      }

      case MessageType.TRANSLATE_SELECTION: {
        handleTranslateSelection(tabId, message.text, message.targetLang);
        respond({ success: true });
        break;
      }

      case MessageType.DRAFT_REPLY: {
        handleDraftReply(tabId, message.text, message.context);
        respond({ success: true });
        break;
      }

      case MessageType.VISUAL_QA: {
        handleVisualQA(tabId, message.image, message.question);
        respond({ success: true });
        break;
      }

      case MessageType.CAPTURE_SCREENSHOT: {
        handleCaptureScreenshot(tabId, message);
        respond({ success: true });
        break;
      }

      case MessageType.CAPTURE_VISIBLE_TAB: {
        captureVisibleTab(tabId).then(async imageData => {
          const compressed = await resizeImage(imageData, 1920, 1920, 0.8);
          sendToPanel({ type: MessageType.SCREENSHOT_DATA, dataUrl: compressed });
        }).catch(error => {
          sendToPanel({ type: MessageType.SCREENSHOT_DATA, error: error.message });
        });
        respond({ success: true });
        break;
      }

      case MessageType.SCREENSHOT_REGION_SELECTED: {
        handleRegionSelected(tabId, message.region, message.viewport);
        respond({ success: true });
        break;
      }

      case MessageType.SCREENSHOT_DATA: {
        if (message.error) {
          sendToPanel({ type: MessageType.SCREENSHOT_DATA, error: message.error });
        }
        respond({ success: true });
        break;
      }

      case MessageType.START_AGENT_TASK: {
        try {
          await agentController.startTask({ id: crypto.randomUUID(), instruction: message.instruction }, tabId);
        } catch (error) {
          sendToPanel({ type: MessageType.AGENT_ERROR, error: error.message });
        }
        respond({ success: true });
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
        respond({ success: true });
        break;
      }

      case MessageType.GET_PROFILE: {
        const profile = await storageManager.getProfile();
        respond({ type: MessageType.PROFILE, profile });
        break;
      }

      case MessageType.SAVE_PROFILE: {
        await storageManager.saveProfile(message.profile);
        respond({ success: true });
        break;
      }

      case MessageType.SAVE_SKILL: {
        const skills = await storageManager.getSkills();
        skills.push(message.skill);
        await storageManager.saveSkills(skills);
        respond({ success: true });
        break;
      }

      case MessageType.UPDATE_SKILL: {
        const skills = await storageManager.getSkills();
        const index = skills.findIndex(s => s.id === message.skill.id);
        if (index >= 0) {
          skills[index] = message.skill;
          await storageManager.saveSkills(skills);
        }
        respond({ success: true });
        break;
      }

      case MessageType.DELETE_SKILL: {
        const skills = await storageManager.getSkills();
        await storageManager.saveSkills(skills.filter(skill => skill.id !== message.id));
        respond({ success: true });
        break;
      }

      case MessageType.GET_SKILLS: {
        const skills = await storageManager.getSkills();
        respond({ type: MessageType.SKILLS_LIST, skills });
        break;
      }

      case MessageType.RUN_SKILL: {
        handleRunSkill(message.skill, message.tabId);
        respond({ success: true });
        break;
      }

      case MessageType.GET_SELECTION: {
        const selection = await storageManager.getLastSelection();
        respond({ text: selection?.text || '', url: selection?.url || '' });
        break;
      }

      case MessageType.SELECTION_CAPTURED: {
        await storageManager.saveLastSelection({ text: message.text || '', url: message.url || '' });
        respond({ success: true });
        break;
      }

      case MessageType.GET_AGENT_STATE: {
        await agentController.ensureRestored();
        const state = agentController.getState();
        respond(state);
        break;
      }

      case MessageType.TOGGLE_DRY_RUN: {
        await agentController.setDryRun(message.enabled);
        respond({ success: true });
        break;
      }

      case MessageType.GET_MODEL_STATUS: {
        respond({ type: MessageType.MODEL_STATUS, status: apiClient.getStatus() });
        break;
      }

      case MessageType.SCAN_PAGE: {
        handleScanPage(tabId);
        respond({ success: true });
        break;
      }

      case MessageType.FIND_ELEMENT: {
        handleFindElement(tabId, message.query);
        respond({ success: true });
        break;
      }

      case MessageType.GET_ACTION_LOGS: {
        const logs = await storageManager.getActionLogs();
        respond({ type: MessageType.ACTION_LOGS, logs });
        break;
      }

      case MessageType.CLEAR_ACTION_LOGS: {
        await storageManager.clearActionLogs();
        respond({ success: true });
        break;
      }

      case MessageType.CLEAR_ALL_DATA: {
        await storageManager.clearActionLogs();
        await storageManager.saveSkills([]);
        await storageManager.saveProfile({});
        await storageManager.saveCredentials({ geminiApiKey: '', groqApiKey: '' });
        await storageManager.savePreferences({});
        respond({ success: true });
        break;
      }

      default:
        respond({ error: 'Unknown message type' });
    }
  } catch (error) {
    console.error('Message handler error:', error);
    respond({ error: error.message });
  }
  return true;
}

async function validateApiKey(key) {
  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${key}`);
    return response.ok;
  } catch {
    return false;
  }
}

async function handleSummarizePage(tabId, url) {
  try {
    const pageCheck = safetyGuard.isPageBlocked(url);
    if (pageCheck.blocked) {
      sendToPanel({ type: MessageType.ERROR, message: `Cannot summarize: ${pageCheck.reason}` });
      return;
    }

    const response = await chrome.tabs.sendMessage(tabId, { type: MessageType.EXTRACT_ARTICLE });
    if (!response?.content) {
      sendToPanel({ type: MessageType.ERROR, message: 'Could not extract article content' });
      return;
    }

    const prefs = await storageManager.getPreferences();
    const language = prefs.language || 'english';
    const summary = await generateSummary(response.content.textContent, language, response.content.title);

    sendToPanel({ type: MessageType.SUMMARY_RESULT, data: { ...summary, source: 'article', url } });
  } catch (error) {
    sendToPanel({ type: MessageType.ERROR, message: createUserMessage(error) });
  }
}

async function handleSummarizeYouTube(tabId, url, videoTitle) {
  try {
    const match = url.match(YOUTUBE_URL_REGEX);
    if (!match) {
      sendToPanel({ type: MessageType.ERROR, message: 'Invalid YouTube URL' });
      return;
    }

    const videoId = match[1];
    const transcript = await fetchYouTubeTranscript(videoId);
    if (!transcript) {
      sendToPanel({ type: MessageType.ERROR, message: 'No transcript available for this video' });
      return;
    }

    const prefs = await storageManager.getPreferences();
    const language = prefs.language || 'english';
    const summary = await generateYouTubeSummary(transcript, language, videoId, videoTitle);

    sendToPanel({ type: MessageType.SUMMARY_RESULT, data: { ...summary, source: 'youtube', url, videoId } });
  } catch (error) {
    sendToPanel({ type: MessageType.ERROR, message: createUserMessage(error) });
  }
}

async function fetchYouTubeTranscript(videoId) {
  const attempts = [
    () => fetchTimedText(videoId, null),
    () => fetchTimedText(videoId, 'en'),
    () => fetchTimedTextFromWatchPage(videoId)
  ];

  for (const attempt of attempts) {
    try {
      const transcript = await attempt();
      if (transcript && transcript.length) return transcript;
    } catch {
      continue;
    }
  }
  return null;
}

async function fetchTimedText(videoId, lang) {
  const params = new URLSearchParams({ v: videoId, fmt: 'json3' });
  if (lang) params.set('lang', lang);

  const response = await fetch(`https://www.youtube.com/api/timedtext?${params.toString()}`);
  if (!response.ok) return null;

  const body = await response.text();
  if (!body.trim()) return null;

  return parseTranscriptBody(body);
}

async function fetchTimedTextFromWatchPage(videoId) {
  const response = await fetch(`https://www.youtube.com/watch?v=${videoId}&hl=en`, {
    headers: { 'Accept-Language': 'en-US,en;q=0.9' }
  });
  if (!response.ok) return null;

  const html = await response.text();
  const playerResponse = extractJsonAfter(html, 'ytInitialPlayerResponse');
  if (!playerResponse) return null;

  const tracks =
    playerResponse?.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
  const track = tracks.find(t => /^en/i.test(t.languageCode || '')) || tracks[0];
  if (!track?.baseUrl) return null;

  const separator = track.baseUrl.includes('?') ? '&' : '?';
  const trackResponse = await fetch(`${track.baseUrl}${separator}fmt=json3`);
  if (!trackResponse.ok) return null;

  const body = await trackResponse.text();
  if (!body.trim()) return null;

  return parseTranscriptBody(body);
}

function parseTranscriptBody(body) {
  try {
    return parseJson3Transcript(JSON.parse(body));
  } catch {
    return parseXmlTranscript(body);
  }
}

function parseJson3Transcript(data) {
  const events = Array.isArray(data?.events) ? data.events : [];
  return events
    .filter(event => event && Array.isArray(event.segs) && event.segs.length)
    .map(event => ({
      start: (Number(event.tStartMs) || 0) / 1000,
      text: event.segs
        .map(seg => seg.utf8 || '')
        .join('')
        .replace(/\s+/g, ' ')
        .trim()
    }))
    .filter(entry => entry.text);
}

function parseXmlTranscript(xml) {
  const matches = String(xml).matchAll(/<text\s+start="([\d.]+)"[^>]*>([\s\S]*?)<\/text>/g);
  const entries = [];

  for (const match of matches) {
    const text = decodeXmlEntities(match[2]).replace(/\s+/g, ' ').trim();
    if (!text) continue;
    entries.push({ start: parseFloat(match[1]) || 0, text });
  }

  return entries;
}

function decodeXmlEntities(text) {
  const amp = String.fromCharCode(38);
  return String(text)
    .replace(new RegExp(`${amp}quot;`, 'g'), '"')
    .replace(new RegExp(`${amp}apos;`, 'g'), "'")
    .replace(new RegExp(`${amp}lt;`, 'g'), '<')
    .replace(new RegExp(`${amp}gt;`, 'g'), '>')
    .replace(new RegExp(`${amp}#39;`, 'g'), "'")
    .replace(new RegExp(`${amp}amp;`, 'g'), amp);
}

function extractJsonAfter(html, key) {
  const source = String(html || '');
  const keyIndex = source.indexOf(key);
  if (keyIndex === -1) return null;

  const equalsIndex = source.indexOf('=', keyIndex + key.length);
  if (equalsIndex === -1) return null;

  let start = equalsIndex + 1;
  while (start < source.length && /\s/.test(source[start])) start++;
  if (source[start] !== '{') return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < source.length; i++) {
    const char = source[i];

    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }

    if (char === '"') {
      inString = true;
      continue;
    }
    if (char === '{') depth++;
    else if (char === '}') {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(source.slice(start, i + 1));
        } catch {
          return null;
        }
      }
    }
  }

  return null;
}

async function generateSummary(content, language, title) {
  const prompt = buildSummaryPrompt({ title, content, language });
  return apiClient.generateWithFallback(prompt, null, SummarySchema);
}

async function generateYouTubeSummary(transcript, language, videoId, videoTitle) {
  const prompt = buildYouTubeSummaryPrompt({ videoTitle, transcript, language });

  const result = await apiClient.generateWithFallback(prompt, null, SummarySchema.extend({
    chapters: z.array(z.object({ timestamp: z.number(), title: z.string() })).optional()
  }));

  if (Array.isArray(result.chapters)) {
    result.chapters = result.chapters
      .filter(chapter => Number.isFinite(chapter.timestamp))
      .map(chapter => ({
        ...chapter,
        url: buildYouTubeChapterUrl(videoId, chapter.timestamp),
        label: formatTimestamp(chapter.timestamp)
      }));
  }

  return result;
}

async function streamToPanel(prompt) {
  let content = '';
  let emitted = false;

  await apiClient.generateStream(prompt, chunk => {
    emitted = true;
    content += chunk;
    sendToPanel({ type: MessageType.CHAT_STREAM_CHUNK, text: chunk });
  });

  return { content: content.trim(), emitted };
}

async function streamGroundedToPanel(prompt) {
  const parser = createGroundedStreamParser();
  let content = '';
  let emitted = false;

  await apiClient.generateStream(prompt, chunk => {
    const { text } = parser.push(chunk);
    if (!text) return;
    emitted = true;
    content += text;
    sendToPanel({ type: MessageType.CHAT_STREAM_CHUNK, text });
  });

  const tail = parser.flush();
  if (tail.text) {
    emitted = true;
    content += tail.text;
    sendToPanel({ type: MessageType.CHAT_STREAM_CHUNK, text: tail.text });
  }

  return { content: content.trim(), grounded: parser.grounded, emitted };
}

async function handlePageChat(tabId, question, history) {
  try {
    const response = await chrome.tabs.sendMessage(tabId, { type: MessageType.GET_PAGE_CONTEXT, maxChars: 15000 });
    if (!response?.text) {
      sendToPanel({ type: MessageType.CHAT_ERROR, error: 'Could not get page content' });
      return;
    }

    const prefs = await storageManager.getPreferences();
    const language = prefs.language || 'english';
    const prompt = buildChatPrompt({
      question,
      pageContext: response.text,
      history,
      language
    });

    let result;
    try {
      result = await streamGroundedToPanel(prompt);
    } catch (streamError) {
      if (streamError?.partial) throw streamError;
      const raw = await apiClient.generateWithFallback(prompt);
      const parsed = parseGroundedAnswer(raw);
      result = { content: parsed.answer, grounded: parsed.grounded };
      sendToPanel({
        type: MessageType.CHAT_COMPLETE,
        message: { role: 'assistant', content: result.content, grounded: result.grounded }
      });
      return;
    }

    sendToPanel({
      type: MessageType.CHAT_COMPLETE,
      message: { role: 'assistant', content: result.content, grounded: result.grounded }
    });
  } catch (error) {
    sendToPanel({ type: MessageType.CHAT_ERROR, error: createUserMessage(error) });
  }
}

async function handleExplainSelection(tabId, text) {
  try {
    const prefs = await storageManager.getPreferences();
    const language = prefs.language || 'english';
    const prompt = buildExplainPrompt({ text, language });

    const result = await streamToPanel(prompt);
    sendToPanel({
      type: MessageType.CHAT_COMPLETE,
      message: { role: 'assistant', content: result.content, grounded: true }
    });
  } catch (error) {
    sendToPanel({ type: MessageType.CHAT_ERROR, error: createUserMessage(error) });
  }
}

async function handleTranslateSelection(tabId, text, targetLang) {
  try {
    const prefs = await storageManager.getPreferences();
    const language = prefs.language || 'english';
    const resolvedTarget = resolveTranslationLanguage(targetLang || prefs.translateLanguage);
    const prompt = buildTranslatePrompt({ text, targetLang: resolvedTarget, language });

    const result = await streamToPanel(prompt);
    sendToPanel({
      type: MessageType.CHAT_COMPLETE,
      message: { role: 'assistant', content: result.content, grounded: true }
    });
  } catch (error) {
    sendToPanel({ type: MessageType.CHAT_ERROR, error: createUserMessage(error) });
  }
}

async function handleDraftReply(tabId, text, context) {
  try {
    const profile = await storageManager.getProfile();
    const prefs = await storageManager.getPreferences();
    const language = prefs.language || 'english';
    const prompt = buildDraftReplyPrompt({ text, context, profile, language });

    const result = await streamToPanel(prompt);
    sendToPanel({
      type: MessageType.CHAT_COMPLETE,
      message: { role: 'assistant', content: result.content, grounded: true }
    });
  } catch (error) {
    sendToPanel({ type: MessageType.CHAT_ERROR, error: createUserMessage(error) });
  }
}

async function handleVisualQA(tabId, image, question) {
  try {
    const prefs = await storageManager.getPreferences();
    const language = prefs.language || 'english';
    const prompt = buildVisualQAPrompt(question, language);

    const result = await apiClient.generateWithFallback(prompt, image, VisualQAResponseSchema, true);
    sendToPanel({ type: MessageType.VISUAL_QA_RESULT, answer: result.answer });
  } catch (error) {
    sendToPanel({ type: MessageType.VISUAL_QA_ERROR, error: createUserMessage(error) });
  }
}

export async function handleScanPage(tabId) {
  try {
    const actionMap = await chrome.tabs.sendMessage(tabId, { type: MessageType.SCAN_ELEMENTS });
    if (!actionMap?.elements) {
      sendToPanel({ type: MessageType.ERROR, message: 'Could not scan this page' });
      return;
    }
    await storageManager.saveCurrentActionMap(actionMap);
    sendToPanel({ type: MessageType.ACTION_MAP_READY, count: actionMap.elements.length });
  } catch (error) {
    sendToPanel({ type: MessageType.ERROR, message: `Scan failed: ${error.message}` });
  }
}

export async function handleFindElement(tabId, query) {
  if (!query || !String(query).trim()) {
    sendToPanel({ type: MessageType.ELEMENT_NOT_FOUND, error: 'Describe what you are looking for' });
    return;
  }

  try {
    const actionMap = await chrome.tabs.sendMessage(tabId, { type: MessageType.SCAN_ELEMENTS });
    if (!actionMap?.elements?.length) {
      sendToPanel({ type: MessageType.ELEMENT_NOT_FOUND, error: 'No interactive elements found on this page' });
      return;
    }

    await storageManager.saveCurrentActionMap(actionMap);

    const prompt = buildFindElementPrompt({ query: String(query).trim(), actionMap });
    const selection = await apiClient.generateWithFallback(prompt, null, ElementSelectionSchema);

    const validation = validateTargetExists(actionMap, selection.targetId);
    if (!validation.valid) {
      sendToPanel({
        type: MessageType.ELEMENT_NOT_FOUND,
        error: validation.reason,
        query: String(query).trim()
      });
      return;
    }

    await chrome.tabs.sendMessage(tabId, {
      type: MessageType.HIGHLIGHT_ELEMENT,
      targetId: selection.targetId
    });

    sendToPanel({
      type: MessageType.ELEMENT_FOUND,
      targetId: selection.targetId,
      reason: selection.reason,
      element: {
        id: validation.element.id,
        elementType: validation.element.elementType,
        label: validation.element.label || validation.element.text || validation.element.placeholder || ''
      },
      query: String(query).trim()
    });
  } catch (error) {
    sendToPanel({
      type: MessageType.ELEMENT_NOT_FOUND,
      error: createUserMessage(error),
      query: String(query).trim()
    });
  }
}

async function handleRunSkill(skill, tabId) {
  try {
    const response = await chrome.tabs.sendMessage(tabId, { type: MessageType.GET_PAGE_CONTEXT, maxChars: 15000 });
    const pageContext = response?.text || '';
    const selection = await getSelectionFromTab(tabId);

    const profile = await storageManager.getProfile();
    const profileContext = [
      profile.name ? `Name: ${profile.name}` : '',
      profile.college ? `College: ${profile.college}` : '',
      profile.skills?.length ? `Skills: ${profile.skills.join(', ')}` : ''
    ]
      .filter(Boolean)
      .join('\n');

    const prompt = buildSkillPrompt({ skill, pageContext, selection, profileContext });

    const result = await streamToPanel(prompt);
    sendToPanel({
      type: MessageType.CHAT_COMPLETE,
      message: { role: 'assistant', content: result.content, grounded: true }
    });
  } catch (error) {
    sendToPanel({ type: MessageType.CHAT_ERROR, error: createUserMessage(error) });
  }
}

async function getSelectionFromTab(tabId) {
  try {
    const response = await chrome.tabs.sendMessage(tabId, { type: MessageType.GET_SELECTION });
    return response?.text || '';
  } catch {
    return '';
  }
}

async function handleCaptureScreenshot(tabId, message) {
  try {
    if (message.region) {
      await chrome.tabs.sendMessage(tabId, { type: MessageType.CAPTURE_SCREENSHOT, region: true });
      return;
    }
    
    const imageData = await captureVisibleTab(tabId);
    const compressed = await resizeImage(imageData, 1920, 1920, 0.8);
    sendToPanel({ type: MessageType.SCREENSHOT_DATA, dataUrl: compressed });
  } catch (error) {
    sendToPanel({ type: MessageType.SCREENSHOT_DATA, error: `Screenshot failed: ${error.message}` });
  }
}

async function handleRegionSelected(tabId, region, viewport) {
  try {
    const imageData = await captureVisibleTab(tabId);
    const cropped = await cropImage(imageData, region, viewport);
    const compressed = await resizeImage(cropped, 1920, 1920, 0.8);
    sendToPanel({ type: MessageType.SCREENSHOT_DATA, dataUrl: compressed });
  } catch (error) {
    sendToPanel({ type: MessageType.SCREENSHOT_DATA, error: `Region capture failed: ${error.message}` });
  }
}

async function captureVisibleTab(tabId) {
  try {
    const tab = await chrome.tabs.get(tabId);
    const windowId = tab?.windowId ?? chrome.windows.WINDOW_ID_CURRENT;
    return await chrome.tabs.captureVisibleTab(windowId, { format: 'png' });
  } catch (error) {
    const text = error?.message || String(error);
    if (/activeTab|permission|capture/i.test(text)) {
      throw new Error('Screen capture permission needed. Click the extension icon on the page first.');
    }
    throw new Error(`Could not capture screen: ${text}`);
  }
}

chrome.runtime.onMessage.addListener(handleMessage);
chrome.runtime.onInstalled.addListener(() => {
  initialize();
});
chrome.runtime.onStartup?.addListener(() => {
  agentController.ensureRestored();
});

initialize();
