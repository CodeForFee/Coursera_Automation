// Content Script - Runs on Coursera pages
// Handles API calls in page context where cookies are available

import {
  getUserId,
  getCourseInfo,
  getVideoMetadata,
  watchVideoStart,
  watchVideoEnd,
  updateVideoProgress,
  completeReading,
} from './api-bridge';
import type { CourseItem, VideoMetadata, ProcessingProgress, ProcessingItem } from '../api/types';

// Extract course slug from URL
function extractSlugFromUrl(url: string): string | null {
  const match = url.match(/coursera\.org\/learn\/([^\/\?]+)/);
  return match ? match[1] : null;
}

// Store slug when page loads
function init(): void {
  const slug = extractSlugFromUrl(window.location.href);
  
  if (slug) {
    console.log(`[Skipera] Detected course: ${slug}`);
    chrome.storage.local.set({ currentSlug: slug });
  }
}

// Watch for URL changes (SPA navigation)
let lastUrl = window.location.href;
const observer = new MutationObserver(() => {
  if (window.location.href !== lastUrl) {
    lastUrl = window.location.href;
    init();
  }
});
observer.observe(document.body, { childList: true, subtree: true });

// Initial check
init();

// Processing state
let isProcessing = false;
let shouldStop = false;
let currentUserId: string | null = null;
let currentCourseId: string | null = null;
let currentProgress: ProcessingProgress | null = null;

// Message handler for API requests from popup/background
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  handleMessage(message, sendResponse);
  return true; // Keep channel open for async response
});

async function handleMessage(
  message: { type: string; payload?: unknown },
  sendResponse: (response: unknown) => void
): Promise<void> {
  console.log('[Skipera Content] Received message:', message.type);

  try {
    switch (message.type) {
      case 'PING': {
        sendResponse({ success: true, message: 'Content script active' });
        break;
      }

      case 'GET_USER_ID': {
        const userId = await getUserId();
        if (userId) {
          currentUserId = userId;
          sendResponse({ success: true, data: userId });
        } else {
          sendResponse({ success: false, error: 'Could not get user ID' });
        }
        break;
      }

      case 'GET_COURSE_INFO': {
        const { slug } = message.payload as { slug: string };
        const result = await getCourseInfo(slug);
        
        if (result) {
          currentCourseId = result.courseId;
          
          const videos = result.items.filter(i => i.contentSummary.typeName === 'lecture').length;
          const readings = result.items.filter(i => i.contentSummary.typeName === 'supplement').length;
          const assignments = result.items.filter(i => 
            i.contentSummary.typeName === 'staffGraded' || 
            i.contentSummary.typeName === 'ungradedAssignment'
          ).length;

          sendResponse({
            success: true,
            data: {
              courseId: result.courseId,
              totalItems: result.items.length,
              videos,
              readings,
              assignments,
              items: result.items,
            },
          });
        } else {
          sendResponse({ success: false, error: 'Could not get course info' });
        }
        break;
      }

      case 'START_PROCESSING': {
        if (isProcessing) {
          sendResponse({ success: false, error: 'Already processing' });
          return;
        }

        const { slug, items } = message.payload as { slug: string; items: CourseItem[] };
        
        // Start processing in background
        processItems(slug, items);
        sendResponse({ success: true, message: 'Processing started' });
        break;
      }

      case 'STOP_PROCESSING': {
        shouldStop = true;
        sendResponse({ success: true, message: 'Stop requested' });
        break;
      }

      case 'GET_PROGRESS': {
        sendResponse({
          success: true,
          data: { isProcessing },
        });
        break;
      }

      default:
        sendResponse({ success: false, error: 'Unknown message type' });
    }
  } catch (error) {
    console.error('[Skipera Content] Error:', error);
    sendResponse({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
}

async function processItems(slug: string, items: CourseItem[]): Promise<void> {
  isProcessing = true;
  shouldStop = false;

  const startTime = Date.now();

  const progress: ProcessingProgress = {
    total: items.length,
    completed: 0,
    failed: 0,
    items: items.map(item => ({ ...item, status: 'pending' as const })),
  };

  currentProgress = progress; // Store for inline popup

  console.log(`[Skipera] 🚀 Starting to process ${items.length} items...`);
  showToast(`🚀 Bắt đầu xử lý ${items.length} items...`, 'info');

  // Get user ID if not already set
  if (!currentUserId) {
    currentUserId = await getUserId();
    if (!currentUserId) {
      chrome.runtime.sendMessage({
        type: 'ERROR',
        payload: 'Could not authenticate. Please make sure you are logged in.',
      });
      isProcessing = false;
      return;
    }
  }

  // Get course ID if not already set
  if (!currentCourseId) {
    const courseInfo = await getCourseInfo(slug);
    if (!courseInfo) {
      chrome.runtime.sendMessage({
        type: 'ERROR',
        payload: 'Could not get course info.',
      });
      isProcessing = false;
      return;
    }
    currentCourseId = courseInfo.courseId;
  }

  // Send initial progress
  sendProgress(progress);

  // Process items in batches for speed (5 items at a time)
  const BATCH_SIZE = 5;
  
  for (let batchStart = 0; batchStart < items.length; batchStart += BATCH_SIZE) {
    if (shouldStop) {
      console.log('[Skipera] Processing stopped by user');
      break;
    }

    const batchEnd = Math.min(batchStart + BATCH_SIZE, items.length);
    const batch = items.slice(batchStart, batchEnd);
    
    console.log(`[Skipera] Processing batch ${Math.floor(batchStart / BATCH_SIZE) + 1} (${batch.length} items)`);

    // Process batch in parallel
    await Promise.all(
      batch.map(async (item, batchIndex) => {
        const i = batchStart + batchIndex;
        const processingItem = progress.items[i] as ProcessingItem;
        
        processingItem.status = 'processing';
        progress.current = item.name;
        sendProgress(progress);

        try {
          let success = false;

          if (item.contentSummary.typeName === 'lecture') {
            success = await processVideo(slug, item);
          } else if (item.contentSummary.typeName === 'supplement') {
            success = await processReading(item.id);
          } else if (item.contentSummary.typeName === 'ungradedAssignment') {
            console.log(`[Skipera] Skipping ungraded: ${item.name}`);
            success = true;
          }

          if (success) {
            processingItem.status = 'completed';
            progress.completed++;
            console.log(`[Skipera] ✓ ${item.name}`);
          } else {
            processingItem.status = 'failed';
            processingItem.error = 'Failed to complete';
            progress.failed++;
            console.log(`[Skipera] ✗ ${item.name}`);
          }
        } catch (error) {
          processingItem.status = 'failed';
          processingItem.error = error instanceof Error ? error.message : 'Unknown error';
          progress.failed++;
        }

        sendProgress(progress);
      })
    );

    // Small delay between batches only
    if (batchEnd < items.length) {
      await new Promise(resolve => setTimeout(resolve, 200));
    }
  }

  isProcessing = false;
  progress.current = undefined;
  
  const endTime = Date.now();
  const totalTime = ((endTime - startTime) / 1000).toFixed(1);
  
  console.log(`[Skipera] ✓ Completed ${progress.completed}/${progress.total} items in ${totalTime}s`);
  if (progress.failed > 0) {
    console.log(`[Skipera] ✗ Failed: ${progress.failed}`);
  }
  
  // Show success toast
  if (progress.completed > 0) {
    showToast(`✓ Hoàn thành ${progress.completed}/${progress.total} items trong ${totalTime}s! Đang refresh...`, 'success');
    
    // Auto refresh after 2 seconds
    setTimeout(() => {
      window.location.reload();
    }, 2000);
  }
  
  chrome.runtime.sendMessage({
    type: 'PROCESSING_COMPLETE',
    payload: progress,
  });
}

async function processVideo(slug: string, item: CourseItem): Promise<boolean> {
  if (!currentUserId || !currentCourseId) return false;

  // Get video metadata
  const metadata = await getVideoMetadata(currentCourseId, item.id);
  if (!metadata) {
    console.error(`[Skipera] Could not get metadata for ${item.name}`);
    return false;
  }

  console.log(`[Skipera] Video "${item.name}" - Can skip: ${metadata.canSkip}`);

  // Type guards
  if (!currentUserId || !currentCourseId) return false;

  if (metadata.canSkip) {
    // Just mark as ended - fastest method
    return await watchVideoEnd(currentUserId, slug, item.id);
  } else {
    // Full flow with minimal delay
    const userId = currentUserId;
    const courseId = currentCourseId;
    
    const started = await watchVideoStart(userId, slug, item.id);
    if (!started) return false;

    // Fire all updates in parallel
    const [progressResult, endResult] = await Promise.all([
      updateVideoProgress(userId, courseId, metadata.trackingId, item.timeCommitment),
      // Tiny delay before ending (Coursera needs this)
      new Promise(resolve => setTimeout(resolve, 100)).then(() => 
        watchVideoEnd(userId, slug, item.id)
      )
    ]);

    return endResult;
  }
}

async function processReading(itemId: string): Promise<boolean> {
  if (!currentUserId || !currentCourseId) return false;
  return await completeReading(currentCourseId, itemId, currentUserId);
}

function sendProgress(progress: ProcessingProgress): void {
  currentProgress = progress; // Update for inline popup
  updateInlinePopup(); // Update inline popup if open
  
  chrome.runtime.sendMessage({
    type: 'PROGRESS_UPDATE',
    payload: progress,
  }).catch(() => {
    // Popup might be closed
  });
}

// Add visual indicator at bottom right with click to open inline popup
function addIndicator(): void {
  if (document.getElementById('skipera-indicator')) return;
  
  const indicator = document.createElement('div');
  indicator.id = 'skipera-indicator';
  indicator.innerHTML = `
    <div id="skipera-badge" style="
      position: fixed !important;
      bottom: 20px !important;
      right: 20px !important;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      padding: 10px 18px;
      border-radius: 25px;
      font-size: 13px;
      font-weight: 600;
      z-index: 2147483647 !important;
      box-shadow: 0 4px 20px rgba(102, 126, 234, 0.5);
      cursor: pointer;
      display: flex !important;
      align-items: center;
      gap: 10px;
      transition: all 0.3s ease;
      pointer-events: auto !important;
      visibility: visible !important;
      opacity: 1 !important;
    "
    onmouseover="this.style.transform='scale(1.05)'; this.style.boxShadow='0 6px 25px rgba(102, 126, 234, 0.6)';"
    onmouseout="this.style.transform='scale(1)'; this.style.boxShadow='0 4px 20px rgba(102, 126, 234, 0.5)';"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
        <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>
      </svg>
      Skipera
    </div>
  `;
  
  document.body.appendChild(indicator);
  
  // Add click handler to show inline popup
  const badge = document.getElementById('skipera-badge');
  if (badge) {
    badge.addEventListener('click', toggleInlinePopup);
  }
  
  // Force visibility
  setTimeout(() => {
    const elem = document.getElementById('skipera-indicator');
    if (elem) {
      elem.style.display = 'block';
      elem.style.visibility = 'visible';
      elem.style.opacity = '1';
    }
  }, 100);
}

// Toggle inline popup
function toggleInlinePopup(): void {
  const existingPopup = document.getElementById('skipera-inline-popup');
  
  if (existingPopup) {
    // Close popup with animation
    existingPopup.style.animation = 'slideOut 0.3s ease forwards';
    setTimeout(() => existingPopup.remove(), 300);
  } else {
    // Open popup
    showInlinePopup();
  }
}

// Show inline popup
function showInlinePopup(): void {
  const popup = document.createElement('div');
  popup.id = 'skipera-inline-popup';
  
  // Get current progress
  const progressText = currentProgress 
    ? `${currentProgress.completed}/${currentProgress.total} (${Math.round((currentProgress.completed + currentProgress.failed) / currentProgress.total * 100)}%)`
    : 'Ready';
  
  popup.innerHTML = `
    <style>
      @keyframes slideIn {
        from { transform: translateY(20px); opacity: 0; }
        to { transform: translateY(0); opacity: 1; }
      }
      @keyframes slideOut {
        from { transform: translateY(0); opacity: 1; }
        to { transform: translateY(20px); opacity: 0; }
      }
    </style>
    <div style="
      position: fixed !important;
      bottom: 80px !important;
      right: 20px !important;
      width: 320px;
      background: linear-gradient(180deg, #1a1a2e 0%, #16213e 100%);
      border-radius: 16px;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
      z-index: 2147483646 !important;
      padding: 20px;
      color: white;
      animation: slideIn 0.3s ease forwards;
      border: 1px solid rgba(255, 255, 255, 0.1);
    ">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
        <h3 style="margin: 0; font-size: 18px; font-weight: 700; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); -webkit-background-clip: text; -webkit-text-fill-color: transparent;">
          ⚡ Skipera
        </h3>
        <div id="skipera-close" style="cursor: pointer; font-size: 20px; opacity: 0.7; transition: opacity 0.2s;"
             onmouseover="this.style.opacity='1'" onmouseout="this.style.opacity='0.7'">
          ✕
        </div>
      </div>
      
      <div style="background: rgba(255, 255, 255, 0.05); padding: 12px; border-radius: 10px; margin-bottom: 12px;">
        <div style="font-size: 13px; color: #8b8b9e; margin-bottom: 4px;">Course</div>
        <div style="font-size: 14px; font-weight: 600;">${extractSlugFromUrl(window.location.href) || 'Not detected'}</div>
      </div>
      
      <div style="background: rgba(255, 255, 255, 0.05); padding: 12px; border-radius: 10px; margin-bottom: 16px;">
        <div style="font-size: 13px; color: #8b8b9e; margin-bottom: 4px;">Progress</div>
        <div data-progress style="font-size: 20px; font-weight: 700; color: #667eea;">${progressText}</div>
      </div>
      
      <button id="skipera-start-btn" style="
        width: 100%;
        padding: 12px;
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        border: none;
        border-radius: 10px;
        color: white;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        transition: transform 0.2s, box-shadow 0.2s;
      "
      onmouseover="this.style.transform='scale(1.02)'; this.style.boxShadow='0 6px 20px rgba(102, 126, 234, 0.4)';"
      onmouseout="this.style.transform='scale(1)'; this.style.boxShadow='none';">
        ${isProcessing ? '⏹️ Stop Processing' : '⚡ Start Auto-Complete'}
      </button>
      
      <div style="margin-top: 12px; text-align: center; font-size: 11px; color: #8b8b9e;">
        Click extension icon for detailed view
      </div>
    </div>
  `;
  
  document.body.appendChild(popup);
  
  // Add event listeners
  const closeBtn = document.getElementById('skipera-close');
  if (closeBtn) {
    closeBtn.addEventListener('click', () => toggleInlinePopup());
  }
  
  const startBtn = document.getElementById('skipera-start-btn');
  if (startBtn) {
    startBtn.addEventListener('click', handleInlineStart);
  }
}

// Handle start/stop from inline popup
async function handleInlineStart(): Promise<void> {
  if (isProcessing) {
    shouldStop = true;
    showToast('⏹️ Stopping...', 'info');
    updateInlinePopupButton('⚡ Start Auto-Complete', false);
  } else {
    const slug = extractSlugFromUrl(window.location.href);
    if (!slug) {
      showToast('❌ No course detected', 'error');
      return;
    }
    
    // Update button to show processing state
    updateInlinePopupButton('⏳ Processing...', true);
    
    // Get course info and start processing
    const courseInfo = await getCourseInfo(slug);
    if (!courseInfo) {
      showToast('❌ Failed to load course', 'error');
      updateInlinePopupButton('⚡ Start Auto-Complete', false);
      return;
    }
    
    const items = courseInfo.items.filter(
      item => item.contentSummary.typeName === 'lecture' || 
              item.contentSummary.typeName === 'supplement' ||
              item.contentSummary.typeName === 'ungradedAssignment'
    );
    
    await processItems(slug, items);
  }
}

// Update inline popup button state
function updateInlinePopupButton(text: string, disabled: boolean): void {
  const btn = document.getElementById('skipera-start-btn');
  if (btn) {
    btn.textContent = text;
    (btn as HTMLButtonElement).disabled = disabled;
    btn.style.opacity = disabled ? '0.6' : '1';
    btn.style.cursor = disabled ? 'not-allowed' : 'pointer';
  }
}

// Update inline popup progress
function updateInlinePopup(): void {
  const progressDiv = document.querySelector('#skipera-inline-popup [data-progress]');
  if (progressDiv && currentProgress) {
    const percentage = Math.round((currentProgress.completed + currentProgress.failed) / currentProgress.total * 100);
    progressDiv.textContent = `${currentProgress.completed}/${currentProgress.total} (${percentage}%)`;
    
    // Update button based on state
    if (isProcessing) {
      updateInlinePopupButton('⏹️ Stop Processing', false);
    } else {
      updateInlinePopupButton('⚡ Start Auto-Complete', false);
    }
  }
}

// Show toast notification
function showToast(message: string, type: 'success' | 'info' | 'error' = 'success'): void {
  // Remove existing toast first
  const existingToast = document.getElementById('skipera-toast');
  if (existingToast) {
    existingToast.remove();
  }
  
  const toast = document.createElement('div');
  toast.id = 'skipera-toast';
  
  const colors = {
    success: { bg: '#10b981', shadow: 'rgba(16, 185, 129, 0.4)' },
    info: { bg: '#3b82f6', shadow: 'rgba(59, 130, 246, 0.4)' },
    error: { bg: '#ef4444', shadow: 'rgba(239, 68, 68, 0.4)' },
  };
  
  const color = colors[type];
  
  toast.innerHTML = `
    <div style="
      position: fixed !important;
      top: 30px !important;
      left: 50% !important;
      transform: translateX(-50%) translateY(-100px);
      background: ${color.bg};
      color: white;
      padding: 16px 24px;
      border-radius: 12px;
      font-size: 15px;
      font-weight: 600;
      z-index: 2147483647 !important;
      box-shadow: 0 10px 30px ${color.shadow};
      display: flex !important;
      align-items: center;
      gap: 12px;
      animation: slideDown 0.4s ease forwards;
      pointer-events: auto !important;
      visibility: visible !important;
      opacity: 1 !important;
    ">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
        <path d="M20 6L9 17l-5-5"/>
      </svg>
      ${message}
    </div>
  `;
  
  // Add animation
  const style = document.createElement('style');
  style.textContent = `
    @keyframes slideDown {
      to { transform: translateX(-50%) translateY(0); }
    }
    @keyframes slideUp {
      from { transform: translateX(-50%) translateY(0); opacity: 1; }
      to { transform: translateX(-50%) translateY(-100px); opacity: 0; }
    }
  `;
  document.head.appendChild(style);
  
  document.body.appendChild(toast);
  
  // Remove after 3 seconds
  setTimeout(() => {
    const toastElement = toast.querySelector('div') as HTMLElement;
    if (toastElement) {
      toastElement.style.animation = 'slideUp 0.4s ease forwards';
      setTimeout(() => toast.remove(), 400);
    }
  }, 3000);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', addIndicator);
} else {
  addIndicator();
}

console.log('[Skipera] Content script loaded');
