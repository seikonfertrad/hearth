import { loadIdeas, loadDrafts, loadDraft, saveDraft, slugify, generateDateSlug, buildFrontmatter } from './file-manager.js';
import { initOutline, populateOutline, toggleOutline, clearOutline, setOutlineCollapsed } from './outline.js';
import { createEditor, getEditorContent, setEditorContent, getWordCount, focusEditor, destroyEditor, deleteLastChar } from './editor.js';
import { initSession, startSession, endSession, snooze, getSnoozeLabel, getSessionDuration, recordKeystroke } from './session.js';

// --- State ---
let selectedIdea = null;
let selectedDraft = null;
let currentTab = 'ideas';
let currentSlug = null;

// --- DOM refs ---
const $ = (id) => document.getElementById(id);

// --- Init ---
async function init() {
  initOutline();

  initSession({
    getWordCount,
    save: doAutoSave,
    onGoalReached: showGoalOverlay,
    deleteChar: deleteLastChar,
  });

  // Load data
  const [ideas, drafts] = await Promise.all([loadIdeas(), loadDrafts()]);

  renderIdeas(ideas);
  renderDrafts(drafts);
  setupEventListeners(ideas);
}

// --- Setup Screen ---

function renderIdeas(ideas) {
  const list = $('ideas-list');
  if (!ideas.length) {
    list.innerHTML = '<div class="empty-state">No ideas found in _backlog.md</div>';
    return;
  }

  list.innerHTML = ideas.map(idea => `
    <div class="idea-card" data-number="${idea.number}">
      <div style="display: flex; align-items: center; gap: 8px;">
        <span class="idea-number">#${idea.number}</span>
        <span class="priority-badge priority-${idea.priority}">${idea.priority}</span>
      </div>
      <div class="idea-title">${escapeHtml(idea.title)}</div>
      <div class="idea-pitch">${escapeHtml(idea.pitch)}</div>
      <div class="idea-meta">
        <span>${escapeHtml(idea.theme)}</span>
        <span>${escapeHtml(idea.format)}</span>
        <span>${idea.status}</span>
      </div>
    </div>
  `).join('');

  // Click to select
  list.querySelectorAll('.idea-card').forEach(card => {
    card.addEventListener('click', () => {
      list.querySelectorAll('.idea-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      selectedIdea = ideas.find(i => i.number === parseInt(card.dataset.number));
      selectedDraft = null;
      updateStartButton();
    });
  });
}

function renderDrafts(drafts) {
  const list = $('drafts-list');
  if (!drafts.length) {
    list.innerHTML = '<div class="empty-state">No drafts yet — start writing!</div>';
    return;
  }

  list.innerHTML = drafts.map(d => `
    <div class="draft-card" data-filename="${escapeAttr(d.filename)}">
      <div class="draft-title">${escapeHtml(d.title)}</div>
      <div class="draft-meta">${d.wordCount} words &middot; ${d.date || 'no date'} &middot; ${d.status}</div>
    </div>
  `).join('');

  list.querySelectorAll('.draft-card').forEach(card => {
    card.addEventListener('click', () => {
      list.querySelectorAll('.draft-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      selectedDraft = drafts.find(d => d.filename === card.dataset.filename);
      selectedIdea = null;
      updateStartButton();
    });
  });
}

function updateStartButton() {
  const btn = $('start-btn');
  if (currentTab === 'blank') {
    btn.disabled = false;
  } else if (currentTab === 'ideas') {
    btn.disabled = !selectedIdea;
  } else if (currentTab === 'drafts') {
    btn.disabled = !selectedDraft;
  }
}

function setupEventListeners(ideas) {
  // Tab switching
  document.querySelectorAll('.setup-tabs .tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.setup-tabs .tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      currentTab = tab.dataset.tab;
      $(`tab-${currentTab}`).classList.add('active');
      updateStartButton();
    });
  });

  // Search filter
  $('idea-search').addEventListener('input', (e) => {
    const query = e.target.value.toLowerCase();
    document.querySelectorAll('.idea-card').forEach(card => {
      const title = card.querySelector('.idea-title').textContent.toLowerCase();
      const pitch = card.querySelector('.idea-pitch').textContent.toLowerCase();
      card.style.display = (title.includes(query) || pitch.includes(query)) ? '' : 'none';
    });
  });

  // Consequence mode toggle
  $('consequence-enabled').addEventListener('change', (e) => {
    $('consequence-settings').classList.toggle('visible', e.target.checked);
  });

  // Clamp grace period to minimum 1 on blur
  $('consequence-grace').addEventListener('blur', (e) => {
    const val = parseInt(e.target.value);
    if (isNaN(val) || val < 1) e.target.value = 1;
  });

  // Start button
  $('start-btn').addEventListener('click', handleStart);

  // Writing screen controls
  $('toggle-outline').addEventListener('click', toggleOutline);
  $('theme-toggle').addEventListener('click', toggleTheme);
  $('keep-writing').addEventListener('click', handleKeepWriting);
  $('save-exit').addEventListener('click', handleSaveExit);

  // Free mode save & quit button
  $('free-exit').addEventListener('click', handleSaveExit);

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    // Cmd+\ to toggle outline
    if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
      e.preventDefault();
      toggleOutline();
    }
    // Cmd+S to save
    if ((e.metaKey || e.ctrlKey) && e.key === 's') {
      e.preventDefault();
      doAutoSave();
    }
    // Block Cmd+R — would reload and lose work
    if ((e.metaKey || e.ctrlKey) && e.key === 'r') {
      e.preventDefault();
    }
  });
}

// --- Writing Session ---

async function handleStart() {
  // Determine goal
  const goalType = document.querySelector('input[name="goal-type"]:checked').value;
  let target = 0;
  if (goalType === 'words') target = parseInt($('goal-words').value) || 500;
  if (goalType === 'time') target = parseInt($('goal-time').value) || 30;

  // Prepare content
  let initialContent = '';
  let title = 'Untitled';

  if (currentTab === 'ideas' && selectedIdea) {
    title = selectedIdea.title;
    currentSlug = generateDateSlug();
    initialContent = buildFrontmatter(title, selectedIdea);
  } else if (currentTab === 'drafts' && selectedDraft) {
    title = selectedDraft.title;
    currentSlug = selectedDraft.filename.replace('.md', '');
    initialContent = await loadDraft(selectedDraft.filename) || '';
  } else {
    // Blank
    title = $('blank-title').value || 'Untitled';
    currentSlug = generateDateSlug();
    initialContent = buildFrontmatter(title, null);
  }

  // Switch to writing screen
  $('setup-screen').classList.remove('active');
  $('writing-screen').classList.add('active');
  $('session-title').textContent = title;

  // Populate outline
  if (currentTab === 'ideas' && selectedIdea) {
    await populateOutline(selectedIdea);
    setOutlineCollapsed(false);
  } else {
    setOutlineCollapsed(true);
  }

  // Create editor
  const editorContainer = $('editor');
  createEditor(editorContainer, initialContent, onEditorChange);

  // Show/hide free mode exit button
  $('free-exit').style.display = (goalType === 'free') ? '' : 'none';

  // Start session (with consequence mode config)
  const consequence = $('consequence-enabled').checked;
  const graceVal = parseInt($('consequence-grace').value);
  const consequenceGrace = Math.max(1, isNaN(graceVal) ? 10 : graceVal);
  await startSession({ type: goalType, target, consequence, consequenceGrace });

  // Focus editor after a brief delay (let kiosk mode settle)
  setTimeout(() => focusEditor(), 200);
}

function onEditorChange(content) {
  // Update word count display reactively
  const words = getWordCount();
  $('word-count').textContent = `${words} word${words !== 1 ? 's' : ''}`;
  // Record keystroke for consequence mode
  recordKeystroke();
}

async function doAutoSave() {
  if (!currentSlug) return;
  const content = getEditorContent();
  if (!content) return;
  await saveDraft(currentSlug, content);
}

function showGoalOverlay() {
  const words = getWordCount();
  const mins = getSessionDuration();
  $('goal-summary').textContent = `You wrote ${words} words in ${mins} minutes.`;
  $('keep-writing').textContent = getSnoozeLabel();
  $('goal-overlay').classList.add('visible');
}

function handleKeepWriting() {
  $('goal-overlay').classList.remove('visible');
  snooze();
  focusEditor();
}

async function handleSaveExit() {
  $('goal-overlay').classList.remove('visible');
  // Save first, then end session (which also saves), then quit
  await doAutoSave();
  await endSession();
  // Small delay to ensure kiosk exit settles before quit
  setTimeout(async () => {
    await window.api.quitApp();
  }, 300);
}

// --- Theme toggle ---
function toggleTheme() {
  document.body.classList.toggle('light');
  document.body.classList.toggle('dark');
}

// --- Helpers ---
function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeAttr(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

// --- Boot ---
document.addEventListener('DOMContentLoaded', init);
