import { loadTheme, loadSource, parseSourceSeeds } from './file-manager.js';

let outlinePanel;
let outlineContent;
let isCollapsed = false;

export function initOutline() {
  outlinePanel = document.getElementById('outline-panel');
  outlineContent = document.getElementById('outline-content');
}

export function toggleOutline() {
  isCollapsed = !isCollapsed;
  outlinePanel.classList.toggle('collapsed', isCollapsed);
}

export function setOutlineCollapsed(collapsed) {
  isCollapsed = collapsed;
  outlinePanel.classList.toggle('collapsed', isCollapsed);
}

export async function populateOutline(idea) {
  if (!idea) {
    outlineContent.innerHTML = '<div class="empty-state">No outline available</div>';
    return;
  }

  const seeds = parseSourceSeeds(idea.sourceSeeds);
  const theme = idea.theme ? await loadTheme(idea.theme) : null;

  let html = '';

  // Title and pitch
  html += `<h2>${escapeHtml(idea.title)}</h2>`;

  html += `<div class="outline-section">`;
  html += `<div class="outline-section-title">Pitch</div>`;
  html += `<p class="outline-pitch">${escapeHtml(idea.pitch)}</p>`;
  html += `</div>`;

  // Format
  if (idea.format) {
    html += `<div class="outline-section">`;
    html += `<div class="outline-section-title">Format</div>`;
    html += `<span class="outline-format">${escapeHtml(idea.format)}</span>`;
    html += `</div>`;
  }

  // Notes
  if (idea.notes) {
    html += `<div class="outline-section">`;
    html += `<div class="outline-section-title">Notes</div>`;
    html += `<p class="outline-pitch">${escapeHtml(idea.notes)}</p>`;
    html += `</div>`;
  }

  // Source seeds
  if (seeds.length > 0) {
    html += `<div class="outline-section">`;
    html += `<div class="outline-section-title">Source Seeds</div>`;
    for (let i = 0; i < seeds.length; i++) {
      const seed = seeds[i];
      html += `<div class="source-seed" data-index="${i}" data-filename="${escapeAttr(seed.filename || '')}" data-raw="${escapeAttr(seed.raw)}">`;
      html += `<div class="source-seed-name">${escapeHtml(seed.label)}</div>`;
      html += `<div class="source-seed-content" id="source-content-${i}"></div>`;
      html += `</div>`;
    }
    html += `</div>`;
  }

  // Theme
  if (theme) {
    html += `<div class="outline-section">`;
    html += `<div class="outline-section-title">Theme: ${escapeHtml(idea.theme)}</div>`;
    html += `<div class="theme-excerpt">${renderThemeMarkdown(theme)}</div>`;
    html += `</div>`;
  }

  outlineContent.innerHTML = html;

  // Attach click handlers for source seeds
  outlineContent.querySelectorAll('.source-seed').forEach(el => {
    el.addEventListener('click', async () => {
      const idx = el.dataset.index;
      const contentEl = document.getElementById(`source-content-${idx}`);
      const isExpanded = contentEl.classList.contains('expanded');

      if (isExpanded) {
        contentEl.classList.remove('expanded');
        return;
      }

      // Load content if not already loaded
      if (!contentEl.dataset.loaded) {
        const filename = el.dataset.filename;
        if (filename) {
          const content = await loadSource(filename);
          if (content) {
            // Show first ~1000 chars to avoid overwhelming the panel
            const preview = content.length > 1000
              ? content.substring(0, 1000) + '\n\n[... truncated]'
              : content;
            contentEl.textContent = preview;
          } else {
            contentEl.textContent = '(Source file not found)';
          }
        } else {
          contentEl.textContent = `Reference: ${el.dataset.raw}`;
        }
        contentEl.dataset.loaded = 'true';
      }

      contentEl.classList.add('expanded');
    });
  });
}

export function clearOutline() {
  if (outlineContent) {
    outlineContent.innerHTML = '';
  }
}

// Simple markdown-to-HTML for theme content
function renderThemeMarkdown(md) {
  if (!md) return '';
  // Remove the top-level title (# Theme Name) since we show it in the section header
  let text = md.replace(/^# .+\n/, '');

  // Escape HTML first
  text = escapeHtml(text);

  // Then convert markdown patterns
  text = text
    // Headers
    .replace(/^## (.+)$/gm, '<h2>$1</h2>')
    .replace(/^### (.+)$/gm, '<h3>$1</h3>')
    // Blockquotes
    .replace(/^&gt; (.+)$/gm, '<blockquote>$1</blockquote>')
    // Bold
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    // Italic
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    // List items
    .replace(/^- (.+)$/gm, '<li>$1</li>')
    .replace(/^(\d+)\. (.+)$/gm, '<li>$2</li>')
    // Paragraphs (double newline)
    .replace(/\n\n/g, '</p><p>')
    // Single newlines within paragraphs
    .replace(/\n/g, '<br>');

  // Merge consecutive blockquotes
  text = text.replace(/<\/blockquote><br><blockquote>/g, '<br>');
  // Wrap list items
  text = text.replace(/(<li>.*<\/li>)/gs, '<ul>$1</ul>');
  // Clean up nested uls
  text = text.replace(/<\/ul><br><ul>/g, '');

  return `<p>${text}</p>`;
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeAttr(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
