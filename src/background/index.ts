// Background Service Worker - Routes messages between popup and content script

import type { ProcessingProgress, Message, CourseItem } from '../api/types';

// Store current state
let currentProgress: ProcessingProgress | null = null;
let isProcessing = false;

// Listen for messages from popup
chrome.runtime.onMessage.addListener((message: Message, sender, sendResponse) => {
  // If message is from content script, handle progress updates
  if (sender.tab) {
    handleContentMessage(message);
    return;
  }
  
  // Otherwise, it's from popup - forward to content script
  handlePopupMessage(message, sendResponse);
  return true;
});

function handleContentMessage(message: Message): void {
  switch (message.type) {
    case 'PROGRESS_UPDATE':
      currentProgress = message.payload as ProcessingProgress;
      isProcessing = true;
      // Forward to popup
      chrome.runtime.sendMessage(message).catch(() => {});
      break;
      
    case 'PROCESSING_COMPLETE':
      currentProgress = message.payload as ProcessingProgress;
      isProcessing = false;
      chrome.runtime.sendMessage(message).catch(() => {});
      break;
      
    case 'ERROR':
      isProcessing = false;
      chrome.runtime.sendMessage(message).catch(() => {});
      break;
  }
}

async function handlePopupMessage(
  message: Message,
  sendResponse: (response: unknown) => void
): Promise<void> {
  try {
    switch (message.type) {
      case 'GET_PROGRESS': {
        sendResponse({
          success: true,
          data: {
            isProcessing,
            progress: currentProgress,
          },
        });
        break;
      }

      case 'GET_COURSE_INFO':
      case 'START_PROCESSING':
      case 'STOP_PROCESSING':
      case 'GET_USER_ID': {
        // Forward to content script in active Coursera tab
        const response = await sendToContentScript(message);
        sendResponse(response);
        break;
      }

      default:
        sendResponse({ success: false, error: 'Unknown message type' });
    }
  } catch (error) {
    console.error('[Skipera Background] Error:', error);
    sendResponse({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
}

async function sendToContentScript(message: Message): Promise<unknown> {
  // Find active Coursera tab
  const tabs = await chrome.tabs.query({ 
    active: true, 
    currentWindow: true,
    url: 'https://www.coursera.org/*'
  });

  if (tabs.length === 0) {
    // Try to find any Coursera tab
    const allCourseraTabs = await chrome.tabs.query({
      url: 'https://www.coursera.org/*'
    });
    
    if (allCourseraTabs.length === 0) {
      return { 
        success: false, 
        error: 'Please open a Coursera course page first' 
      };
    }
    
    // Use the first Coursera tab found
    const tabId = allCourseraTabs[0].id;
    if (!tabId) {
      return { success: false, error: 'No valid Coursera tab found' };
    }
    
    try {
      return await chrome.tabs.sendMessage(tabId, message);
    } catch (error) {
      return { 
        success: false, 
        error: 'Content script not ready. Please refresh the Coursera page.' 
      };
    }
  }

  const tabId = tabs[0].id;
  if (!tabId) {
    return { success: false, error: 'No valid tab found' };
  }

  try {
    return await chrome.tabs.sendMessage(tabId, message);
  } catch (error) {
    return { 
      success: false, 
      error: 'Content script not ready. Please refresh the Coursera page.' 
    };
  }
}

// Track current course slug from URL
chrome.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url?.includes('coursera.org/learn/')) {
    const match = tab.url.match(/coursera\.org\/learn\/([^\/\?]+)/);
    if (match) {
      chrome.storage.local.set({ currentSlug: match[1] });
    }
  }
});

chrome.tabs.onActivated.addListener(async (activeInfo) => {
  try {
    const tab = await chrome.tabs.get(activeInfo.tabId);
    if (tab.url?.includes('coursera.org/learn/')) {
      const match = tab.url.match(/coursera\.org\/learn\/([^\/\?]+)/);
      if (match) {
        chrome.storage.local.set({ currentSlug: match[1] });
      }
    }
  } catch (error) {
    // Tab might not exist
  }
});

console.log('[Skipera] Background service worker loaded');
