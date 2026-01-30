import { ProcessingProgress, CourseItem } from '../api/types';

// DOM Elements
const authError = document.getElementById('auth-error') as HTMLElement;
const connectedStatus = document.getElementById('connected-status') as HTMLElement;
const errorMessageToken = document.getElementById('error-message') as HTMLElement;
const errorText = document.getElementById('error-text') as HTMLElement;
const courseInput = document.getElementById('course-slug') as HTMLInputElement;
const reloadBtn = document.getElementById('reload-btn') as HTMLButtonElement;
const courseInfoCard = document.getElementById('course-info-card') as HTMLElement;
const statsVideos = document.getElementById('stats-videos') as HTMLElement;
const statsReadings = document.getElementById('stats-readings') as HTMLElement;
const statsTasks = document.getElementById('stats-tasks') as HTMLElement;
const autoStartSwitch = document.getElementById('auto-start') as HTMLInputElement;
const progressCard = document.getElementById('progress-card') as HTMLElement;
const progressPercent = document.getElementById('progress-percent') as HTMLElement;
const progressCount = document.getElementById('progress-count') as HTMLElement;
const progressBar = document.getElementById('progress-bar') as HTMLElement;
const currentItemBox = document.getElementById('current-item-box') as HTMLElement;
const currentItemName = document.getElementById('current-item-name') as HTMLElement;
const startBtn = document.getElementById('start-btn') as HTMLButtonElement;
const stopBtn = document.getElementById('stop-btn') as HTMLButtonElement;

// State
let courseInfo: any = null;
let isProcessing = false;
let isLoading = false;

// Initialize
function init() {
    // Load saved state
    chrome.storage.local.get(['currentSlug', 'autoStart'], (result) => {
        if (result.autoStart !== undefined) {
            autoStartSwitch.checked = result.autoStart;
        }

        if (result.currentSlug) {
            courseInput.value = result.currentSlug;
            autoFetchCourseInfo(result.currentSlug);
        }
    });

    // Check initial processing state
    chrome.runtime.sendMessage({ type: 'GET_PROGRESS' }, (response) => {
        if (response?.success && response.data) {
            isProcessing = response.data.isProcessing;
            updateUIState();
            if (response.data.progress) {
                updateProgress(response.data.progress);
            }
        }
    });

    // Check auth
    checkAuth();

    // Listeners
    reloadBtn.addEventListener('click', fetchCourseInfo);
    startBtn.addEventListener('click', startProcessing);
    stopBtn.addEventListener('click', stopProcessing);

    autoStartSwitch.addEventListener('change', (e) => {
        chrome.storage.local.set({ autoStart: (e.target as HTMLInputElement).checked });
    });

    // Message listener
    chrome.runtime.onMessage.addListener((message) => {
        if (message.type === 'PROGRESS_UPDATE') {
            isProcessing = true;
            updateUIState();
            updateProgress(message.payload);
        } else if (message.type === 'PROCESSING_COMPLETE') {
            isProcessing = false;
            updateUIState();
            updateProgress(message.payload);
        } else if (message.type === 'ERROR') {
            isProcessing = false;
            updateUIState();
            showError(message.payload);
        }
    });
}

async function checkAuth() {
    try {
        const response = await chrome.runtime.sendMessage({ type: 'GET_USER_ID' });
        if (response?.success) {
            authError.classList.add('hidden');
            connectedStatus.classList.remove('hidden');
        } else {
            authError.classList.remove('hidden');
            connectedStatus.classList.add('hidden');
        }
    } catch {
        authError.classList.remove('hidden');
        connectedStatus.classList.add('hidden');
    }
}

async function autoFetchCourseInfo(slug: string) {
    if (!slug.trim() || isProcessing || courseInfo) return;

    // Logic same as fetch but silent/auto logic can be applied differently if needed
    // For now we reuse fetch logic but maybe suppress error visually if needed
    // Or just call fetchCourseInfo()
    fetchCourseInfo();
}

async function fetchCourseInfo() {
    const slug = courseInput.value.trim();
    if (!slug) {
        showError('Please enter a course slug');
        return;
    }

    isLoading = true;
    reloadBtn.disabled = true;
    reloadBtn.style.opacity = '0.5';
    errorMessageToken.classList.add('hidden');

    try {
        const response = await chrome.runtime.sendMessage({
            type: 'GET_COURSE_INFO',
            payload: { slug },
        });

        if (response?.success) {
            courseInfo = response.data;
            renderCourseInfo(courseInfo);

            // Auto start check
            if (autoStartSwitch.checked && !isProcessing) {
                setTimeout(startProcessing, 1000);
            }
        } else {
            showError(response?.error || 'Failed to fetch info');
        }
    } catch (err) {
        showError('Communication error');
    } finally {
        isLoading = false;
        reloadBtn.disabled = false;
        reloadBtn.style.opacity = '1';
    }
}

function renderCourseInfo(info: any) {
    courseInfoCard.classList.remove('hidden');
    statsVideos.textContent = info.videos;
    statsReadings.textContent = info.readings;
    statsTasks.textContent = info.assignments;
    updateUIState();
}

async function startProcessing() {
    if (!courseInfo) return;

    const itemsToProcess = courseInfo.items.filter((item: any) =>
        item.contentSummary.typeName === 'lecture' ||
        item.contentSummary.typeName === 'supplement' ||
        item.contentSummary.typeName === 'ungradedAssignment'
    );

    if (itemsToProcess.length === 0) {
        showError('No items to process');
        return;
    }

    errorMessageToken.classList.add('hidden');

    try {
        const response = await chrome.runtime.sendMessage({
            type: 'START_PROCESSING',
            payload: { slug: courseInput.value.trim(), items: itemsToProcess },
        });

        if (response?.success) {
            isProcessing = true;
            updateUIState();
        } else {
            showError(response?.error);
        }
    } catch (err) {
        showError('Failed to start');
    }
}

async function stopProcessing() {
    try {
        await chrome.runtime.sendMessage({ type: 'STOP_PROCESSING' });
        isProcessing = false;
        updateUIState();
    } catch (err) {
        console.error(err);
    }
}

function updateProgress(progress: ProcessingProgress) {
    progressCard.classList.remove('hidden');

    const percent = Math.round((progress.completed + progress.failed) / progress.total * 100) || 0;
    progressPercent.textContent = `${percent}%`;
    progressCount.textContent = `${progress.completed}/${progress.total} Items`;
    progressBar.style.width = `${percent}%`;

    if (progress.current) {
        currentItemBox.classList.remove('hidden');
        currentItemName.textContent = `Processing: ${progress.current}`;
    } else {
        currentItemBox.classList.add('hidden');
    }
}

function updateUIState() {
    if (isProcessing) {
        startBtn.classList.add('hidden');
        stopBtn.classList.remove('hidden');
        courseInput.disabled = true;
        reloadBtn.disabled = true;
    } else {
        startBtn.classList.remove('hidden');
        stopBtn.classList.add('hidden');
        courseInput.disabled = false;
        reloadBtn.disabled = false;

        // Only enable start if we have course info
        startBtn.disabled = !courseInfo;
        if (!courseInfo) {
            startBtn.style.opacity = '0.5';
        } else {
            startBtn.style.opacity = '1';
        }
    }
}

function showError(msg: string) {
    errorMessageToken.classList.remove('hidden');
    errorText.textContent = msg;
}

// Start
init();
