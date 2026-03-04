// Session management — timer, word count tracking, kiosk lock/unlock, consequence mode

let sessionConfig = null; // { type: 'words'|'time'|'free', target: number }
let sessionStartTime = null;
let sessionTimer = null;
let autoSaveTimer = null;
let goalReached = false;
let snoozeEndTime = null;

// Consequence mode state
let consequenceEnabled = false;
let consequenceGrace = 0; // seconds before deletion starts
let lastKeystrokeTime = null;
let consequenceState = 'ok'; // 'ok' | 'danger'
let deletionStartTime = null;
let lastDeleteTime = 0;

let getWordCountFn = null;
let saveFn = null;
let onGoalReachedFn = null;
let deleteCharFn = null;

const $ = (id) => document.getElementById(id);

export function initSession(opts) {
  getWordCountFn = opts.getWordCount;
  saveFn = opts.save;
  onGoalReachedFn = opts.onGoalReached;
  deleteCharFn = opts.deleteChar;
}

export async function startSession(config) {
  sessionConfig = config;
  sessionStartTime = Date.now();
  goalReached = false;
  snoozeEndTime = null;

  // Consequence mode — use explicit check for undefined/null, not ||, so 0 works
  consequenceEnabled = config.consequence || false;
  consequenceGrace = (config.consequenceGrace != null) ? config.consequenceGrace : 10;
  lastKeystrokeTime = Date.now();
  consequenceState = 'ok';

  // Always enter kiosk mode for distraction-free writing
  await window.api.enterKiosk();

  // Start tracking — fast tick for responsive consequence mode
  sessionTimer = setInterval(tick, 30);

  // Auto-save every 10 seconds
  autoSaveTimer = setInterval(() => {
    if (saveFn) saveFn();
  }, 10000);

  updateProgress();
}

// Called by the editor on every keystroke
export function recordKeystroke() {
  lastKeystrokeTime = Date.now();

  // Immediately clear consequence state if we were deleting
  if (consequenceState !== 'ok') {
    consequenceState = 'ok';
    stopDeleting();
    updateConsequenceVisual();
  }
}

function tick() {
  updateProgress();
  checkGoal();
  if (consequenceEnabled && !goalReached) {
    checkConsequence();
  }
}

function checkConsequence() {
  if (!lastKeystrokeTime) return;

  const idleSeconds = (Date.now() - lastKeystrokeTime) / 1000;

  if (idleSeconds <= consequenceGrace) {
    // Within grace period — all good
    if (consequenceState !== 'ok') {
      consequenceState = 'ok';
      stopDeleting();
      updateConsequenceVisual();
    }
  } else {
    // Past grace — danger: red glow + accelerating deletion together
    if (consequenceState !== 'danger') {
      consequenceState = 'danger';
      deletionStartTime = Date.now();
      updateConsequenceVisual();
    }
    doAcceleratingDeletion();
  }
}

function doAcceleratingDeletion() {
  if (!deletionStartTime || !deleteCharFn) return;

  const deletingFor = (Date.now() - deletionStartTime) / 1000; // seconds since deletion started
  // Interval decreases over time: starts at 500ms, drops toward 30ms
  // At 0s: 500ms per char (2/sec)
  // At 5s: ~100ms per char (10/sec)
  // At 10s+: ~30ms per char (33/sec) — shredding
  const interval = Math.max(30, 500 - deletingFor * 80);

  const now = Date.now();
  if (now - lastDeleteTime >= interval) {
    deleteCharFn();
    lastDeleteTime = now;
  }
}

function stopDeleting() {
  deletionStartTime = null;
  lastDeleteTime = 0;
}

function updateConsequenceVisual() {
  const editorPanel = $('editor-panel');
  editorPanel.classList.remove('consequence-warning', 'consequence-danger');
  if (consequenceState === 'danger') {
    editorPanel.classList.add('consequence-danger');
  }
}

function updateProgress() {
  const progressBar = $('progress-bar');
  const progressText = $('progress-text');
  const progressContainer = $('progress-container');
  const wordCountEl = $('word-count');

  const words = getWordCountFn ? getWordCountFn() : 0;
  wordCountEl.textContent = `${words} word${words !== 1 ? 's' : ''}`;

  if (!sessionConfig || sessionConfig.type === 'free') {
    progressContainer.classList.add('hidden');
    return;
  }

  progressContainer.classList.remove('hidden');

  if (sessionConfig.type === 'words') {
    const pct = Math.min(100, (words / sessionConfig.target) * 100);
    progressBar.style.width = `${pct}%`;
    progressText.textContent = `${words} / ${sessionConfig.target} words`;
  } else if (sessionConfig.type === 'time') {
    const elapsed = (Date.now() - sessionStartTime) / 1000 / 60; // minutes
    const target = snoozeEndTime
      ? (snoozeEndTime - sessionStartTime) / 1000 / 60
      : sessionConfig.target;
    const pct = Math.min(100, (elapsed / target) * 100);
    const remaining = Math.max(0, Math.ceil(target - elapsed));
    progressBar.style.width = `${pct}%`;
    progressText.textContent = `${remaining} min remaining`;
  }
}

function checkGoal() {
  if (goalReached || !sessionConfig || sessionConfig.type === 'free') return;

  let reached = false;
  if (sessionConfig.type === 'words') {
    const words = getWordCountFn ? getWordCountFn() : 0;
    reached = words >= sessionConfig.target;
  } else if (sessionConfig.type === 'time') {
    const elapsed = (Date.now() - sessionStartTime) / 1000 / 60;
    const target = snoozeEndTime
      ? (snoozeEndTime - sessionStartTime) / 1000 / 60
      : sessionConfig.target;
    reached = elapsed >= target;
  }

  if (reached && !goalReached) {
    goalReached = true;
    // Stop consequence mode when goal is reached
    stopDeleting();
    consequenceState = 'ok';
    updateConsequenceVisual();
    if (onGoalReachedFn) onGoalReachedFn();
  }
}

// Returns the label for the snooze button based on session type
export function getSnoozeLabel() {
  if (!sessionConfig) return 'Keep Writing';
  if (sessionConfig.type === 'words') return 'Keep Writing (+200 words)';
  if (sessionConfig.type === 'time') return 'Keep Writing (+10 min)';
  return 'Keep Writing';
}

export function snooze() {
  goalReached = false;
  lastKeystrokeTime = Date.now(); // reset idle timer on snooze

  if (sessionConfig.type === 'words') {
    const words = getWordCountFn ? getWordCountFn() : 0;
    sessionConfig.target = words + 200;
  } else if (sessionConfig.type === 'time') {
    snoozeEndTime = Date.now() + 10 * 60 * 1000;
  }
}

export async function endSession() {
  // Stop timers
  if (sessionTimer) {
    clearInterval(sessionTimer);
    sessionTimer = null;
  }
  if (autoSaveTimer) {
    clearInterval(autoSaveTimer);
    autoSaveTimer = null;
  }
  stopDeleting();

  // Clear visual state
  consequenceState = 'ok';
  updateConsequenceVisual();

  // Final save
  if (saveFn) await saveFn();

  // Exit kiosk
  await window.api.exitKiosk();

  sessionConfig = null;
  sessionStartTime = null;
  goalReached = false;
  snoozeEndTime = null;
}

export function getSessionDuration() {
  if (!sessionStartTime) return 0;
  return Math.round((Date.now() - sessionStartTime) / 1000 / 60);
}

export function isGoalReached() {
  return goalReached;
}
