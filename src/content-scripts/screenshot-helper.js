import { MessageType } from '../shared/types.js';

let selectionOverlay = null;
let startX = 0;
let startY = 0;
let isSelecting = false;
let currentRequestId = null;

function createOverlay() {
  if (selectionOverlay) return selectionOverlay;
  
  selectionOverlay = document.createElement('div');
  selectionOverlay.id = 'sahayak-selection-overlay';
  selectionOverlay.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    width: 100vw;
    height: 100vh;
    background: rgba(0, 0, 0, 0.3);
    z-index: 2147483647;
    cursor: crosshair;
    pointer-events: none;
  `;
  
  const selectionBox = document.createElement('div');
  selectionBox.id = 'sahayak-selection-box';
  selectionBox.style.cssText = `
    position: absolute;
    border: 2px solid #2563eb;
    background: rgba(37, 99, 235, 0.1);
    pointer-events: none;
    display: none;
  `;
  
  const instructions = document.createElement('div');
  instructions.id = 'sahayak-selection-instructions';
  instructions.style.cssText = `
    position: fixed;
    top: 20px;
    left: 50%;
    transform: translateX(-50%);
    background: #1e293b;
    color: white;
    padding: 12px 24px;
    border-radius: 8px;
    font-size: 14px;
    font-family: system-ui, sans-serif;
    z-index: 2147483648;
    pointer-events: none;
    box-shadow: 0 4px 12px rgba(0,0,0,0.3);
  `;
  instructions.textContent = 'Drag to select region. Press Escape to cancel.';
  
  selectionOverlay.appendChild(selectionBox);
  document.body.appendChild(selectionOverlay);
  document.body.appendChild(instructions);
  
  return selectionOverlay;
}

function removeOverlay() {
  if (selectionOverlay) {
    selectionOverlay.remove();
    selectionOverlay = null;
  }
  const instructions = document.getElementById('sahayak-selection-instructions');
  if (instructions) instructions.remove();
}

function handleMouseDown(e) {
  if (e.button !== 0) return;
  isSelecting = true;
  startX = e.clientX;
  startY = e.clientY;
  
  const selectionBox = document.getElementById('sahayak-selection-box');
  selectionBox.style.left = startX + 'px';
  selectionBox.style.top = startY + 'px';
  selectionBox.style.width = '0';
  selectionBox.style.height = '0';
  selectionBox.style.display = 'block';
}

function handleMouseMove(e) {
  if (!isSelecting) return;
  
  const currentX = e.clientX;
  const currentY = e.clientY;
  
  const left = Math.min(startX, currentX);
  const top = Math.min(startY, currentY);
  const width = Math.abs(currentX - startX);
  const height = Math.abs(currentY - startY);
  
  const selectionBox = document.getElementById('sahayak-selection-box');
  selectionBox.style.left = left + 'px';
  selectionBox.style.top = top + 'px';
  selectionBox.style.width = width + 'px';
  selectionBox.style.height = height + 'px';
}

async function handleMouseUp() {
  if (!isSelecting) return;
  isSelecting = false;
  
  const selectionBox = document.getElementById('sahayak-selection-box');
  const rect = {
    x: parseInt(selectionBox.style.left),
    y: parseInt(selectionBox.style.top),
    width: parseInt(selectionBox.style.width),
    height: parseInt(selectionBox.style.height)
  };
  
  removeOverlay();
  cleanupListeners();
  
  if (rect.width < 10 || rect.height < 10) {
    chrome.runtime.sendMessage({ type: MessageType.SCREENSHOT_DATA, error: 'Selection too small', requestId: currentRequestId });
    return;
  }
  
  chrome.runtime.sendMessage({
    type: MessageType.SCREENSHOT_REGION_SELECTED,
    region: rect,
    viewport: { width: window.innerWidth, height: window.innerHeight },
    requestId: currentRequestId
  });
}

function cleanupListeners() {
  document.removeEventListener('mousedown', handleMouseDown);
  document.removeEventListener('mousemove', handleMouseMove);
  document.removeEventListener('mouseup', handleMouseUp);
  document.removeEventListener('keydown', handleKeyDown);
}

function handleKeyDown(e) {
  if (e.key === 'Escape') {
    removeOverlay();
    cleanupListeners();
    chrome.runtime.sendMessage({ type: MessageType.SCREENSHOT_DATA, error: 'Cancelled by user', requestId: currentRequestId });
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === MessageType.CAPTURE_SCREENSHOT) {
    currentRequestId = message.requestId || null;
    if (message.region) {
      createOverlay();
      document.addEventListener('mousedown', handleMouseDown);
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.addEventListener('keydown', handleKeyDown);
      sendResponse({ success: true });
    } else {
      chrome.runtime.sendMessage({ type: MessageType.CAPTURE_VISIBLE_TAB, requestId: currentRequestId });
      sendResponse({ success: true });
    }
    return true;
  }
});