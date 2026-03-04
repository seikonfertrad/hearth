const { app, BrowserWindow, ipcMain, globalShortcut, shell } = require('electron');
const path = require('path');
const fs = require('fs');

const BLOG_WRITING_DIR = path.join(require('os').homedir(), 'Claude', 'blog-writing');
const isDev = process.argv.includes('--dev');

let mainWindow;
let isKioskActive = false;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 800,
    minHeight: 600,
    titleBarStyle: 'hidden',
    backgroundColor: '#1a1a2e',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  if (isDev) {
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  }

  mainWindow.on('close', (e) => {
    if (isKioskActive) {
      e.preventDefault();
    }
  });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  app.quit();
});

// --- IPC Handlers ---

// Parse _backlog.md into structured ideas
ipcMain.handle('get-ideas', async () => {
  const backlogPath = path.join(BLOG_WRITING_DIR, 'ideas', '_backlog.md');
  try {
    const content = fs.readFileSync(backlogPath, 'utf-8');
    return parseBacklog(content);
  } catch (err) {
    console.error('Failed to read backlog:', err);
    return [];
  }
});

// Get list of existing drafts
ipcMain.handle('get-drafts', async () => {
  const draftsDir = path.join(BLOG_WRITING_DIR, 'drafts');
  try {
    if (!fs.existsSync(draftsDir)) {
      fs.mkdirSync(draftsDir, { recursive: true });
    }
    const files = fs.readdirSync(draftsDir).filter(f => f.endsWith('.md'));
    return files.map(f => {
      const content = fs.readFileSync(path.join(draftsDir, f), 'utf-8');
      const frontmatter = parseFrontmatter(content);
      const body = content.replace(/^---[\s\S]*?---\n?/, '');
      const wordCount = body.trim().split(/\s+/).filter(Boolean).length;
      return {
        filename: f,
        title: frontmatter.title || f.replace('.md', ''),
        date: frontmatter.date || '',
        status: frontmatter.status || 'draft',
        wordCount,
      };
    });
  } catch (err) {
    console.error('Failed to read drafts:', err);
    return [];
  }
});

// Load a theme file
ipcMain.handle('get-theme', async (_, themeName) => {
  // Map theme display names to filenames
  const themeFileMap = {
    'Coordination & Governance': 'coordination-and-governance.md',
    'Drive, Ambition & Comfort': 'drive-ambition-and-comfort.md',
    'Bounded Rationality & Epistemics': 'bounded-rationality-and-epistemics.md',
    'Parenting, Family & Growing Up': 'parenting-family-and-growing-up.md',
    'Culture, Confrontation & Good Faith': 'culture-confrontation-and-good-faith.md',
    'Language & Communication': 'language-and-communication.md',
    'Community Building & EA': 'community-building-and-ea.md',
    'AI & Technology': 'ai-and-technology.md',
    'Personal Identity & Growth': 'personal-identity-and-growth.md',
    'Aesthetics, Beauty & Inspiration': 'aesthetics-beauty-and-inspiration.md',
  };

  const filename = themeFileMap[themeName];
  if (!filename) return null;

  const themePath = path.join(BLOG_WRITING_DIR, 'themes', filename);
  try {
    return fs.readFileSync(themePath, 'utf-8');
  } catch (err) {
    console.error('Failed to read theme:', err);
    return null;
  }
});

// Load a source file
ipcMain.handle('get-source', async (_, sourceName) => {
  // Search across all source subdirectories
  const sourceDirs = ['desktop-notes', 'roam-exports', 'old-blog-posts'];
  for (const dir of sourceDirs) {
    const sourcePath = path.join(BLOG_WRITING_DIR, 'sources', dir, sourceName);
    try {
      if (fs.existsSync(sourcePath)) {
        return fs.readFileSync(sourcePath, 'utf-8');
      }
    } catch (err) {
      continue;
    }
  }
  // Try exact path match
  const directPath = path.join(BLOG_WRITING_DIR, 'sources', sourceName);
  try {
    if (fs.existsSync(directPath)) {
      return fs.readFileSync(directPath, 'utf-8');
    }
  } catch {
    // fall through
  }
  return null;
});

// Save draft
ipcMain.handle('save-draft', async (_, { filename, content }) => {
  const draftsDir = path.join(BLOG_WRITING_DIR, 'drafts');
  if (!fs.existsSync(draftsDir)) {
    fs.mkdirSync(draftsDir, { recursive: true });
  }
  const filePath = path.join(draftsDir, filename);
  try {
    fs.writeFileSync(filePath, content, 'utf-8');
    return { success: true };
  } catch (err) {
    console.error('Failed to save draft:', err);
    return { success: false, error: err.message };
  }
});

// Load draft
ipcMain.handle('load-draft', async (_, filename) => {
  const filePath = path.join(BLOG_WRITING_DIR, 'drafts', filename);
  try {
    return fs.readFileSync(filePath, 'utf-8');
  } catch (err) {
    console.error('Failed to load draft:', err);
    return null;
  }
});

// Enter kiosk mode
ipcMain.handle('enter-kiosk', async () => {
  if (isDev) {
    console.log('[DEV] Kiosk mode simulated — going fullscreen but not locking');
    mainWindow.setFullScreen(true);
    isKioskActive = false; // don't block close in dev
    return { success: true, dev: true };
  }

  try {
    // setKiosk(true) makes the window fullscreen AND sets macOS presentation options
    // (hides dock, menu bar, blocks Cmd+Tab, Force Quit, etc.)
    mainWindow.setKiosk(true);
    mainWindow.setClosable(false);
    isKioskActive = true;

    // Block Cmd+Q, Cmd+W, Cmd+R as extra safety
    globalShortcut.register('CommandOrControl+Q', () => {});
    globalShortcut.register('CommandOrControl+W', () => {});
    globalShortcut.register('CommandOrControl+R', () => {});

    return { success: true };
  } catch (err) {
    console.error('Failed to enter kiosk:', err);
    return { success: false, error: err.message };
  }
});

// Exit kiosk mode
ipcMain.handle('exit-kiosk', async () => {
  try {
    isKioskActive = false;
    mainWindow.setKiosk(false);
    mainWindow.setClosable(true);
    mainWindow.setFullScreenable(true);

    globalShortcut.unregisterAll();

    return { success: true };
  } catch (err) {
    console.error('Failed to exit kiosk:', err);
    return { success: false, error: err.message };
  }
});

// Quit app
ipcMain.handle('quit-app', async () => {
  isKioskActive = false;
  globalShortcut.unregisterAll();
  mainWindow.setClosable(true);
  // Open the drafts folder in Finder before quitting
  const draftsDir = path.join(BLOG_WRITING_DIR, 'drafts');
  shell.openPath(draftsDir);
  // Small delay so Finder opens before the app exits
  setTimeout(() => app.exit(0), 500);
});

// --- Parsing helpers ---

function parseBacklog(content) {
  const ideas = [];
  const lines = content.split('\n');
  let currentIdea = null;
  let currentPriority = '';

  for (const line of lines) {
    // Priority sections
    if (line.startsWith('## High Priority')) {
      currentPriority = 'high';
      continue;
    }
    if (line.startsWith('## Medium Priority')) {
      currentPriority = 'medium';
      continue;
    }
    if (line.startsWith('## Lower Priority')) {
      currentPriority = 'lower';
      continue;
    }
    if (line.startsWith('## Previously Published')) {
      break; // Stop at previously published
    }

    // Idea headers: ### 1. Title
    const ideaMatch = line.match(/^### (\d+)\.\s+(.+)/);
    if (ideaMatch) {
      if (currentIdea) ideas.push(currentIdea);
      currentIdea = {
        number: parseInt(ideaMatch[1]),
        title: ideaMatch[2].trim(),
        pitch: '',
        sourceSeeds: '',
        format: '',
        theme: '',
        status: 'seed',
        notes: '',
        priority: currentPriority,
      };
      continue;
    }

    if (!currentIdea) continue;

    // Fields
    const pitchMatch = line.match(/^- \*\*Pitch\*\*:\s*(.+)/);
    if (pitchMatch) { currentIdea.pitch = pitchMatch[1]; continue; }

    const seedsMatch = line.match(/^- \*\*Source seeds\*\*:\s*(.+)/);
    if (seedsMatch) { currentIdea.sourceSeeds = seedsMatch[1]; continue; }

    const formatMatch = line.match(/^- \*\*Format\*\*:\s*(.+)/);
    if (formatMatch) { currentIdea.format = formatMatch[1]; continue; }

    const themeMatch = line.match(/^- \*\*Theme\*\*:\s*(.+)/);
    if (themeMatch) { currentIdea.theme = themeMatch[1]; continue; }

    const statusMatch = line.match(/^- \*\*Status\*\*:\s*(.+)/);
    if (statusMatch) { currentIdea.status = statusMatch[1]; continue; }

    const notesMatch = line.match(/^- \*\*Notes\*\*:\s*(.+)/);
    if (notesMatch) { currentIdea.notes = notesMatch[1]; continue; }
  }

  if (currentIdea) ideas.push(currentIdea);
  return ideas;
}

function parseFrontmatter(content) {
  const match = content.match(/^---\n([\s\S]*?)\n---/);
  if (!match) return {};
  const fm = {};
  for (const line of match[1].split('\n')) {
    const [key, ...rest] = line.split(':');
    if (key && rest.length) {
      fm[key.trim()] = rest.join(':').trim().replace(/^["']|["']$/g, '');
    }
  }
  return fm;
}
