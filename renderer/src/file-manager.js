// File manager — thin wrapper over preload API for loading blog-writing content

export async function loadIdeas() {
  return await window.api.getIdeas();
}

export async function loadDrafts() {
  return await window.api.getDrafts();
}

export async function loadTheme(themeName) {
  return await window.api.getTheme(themeName);
}

export async function loadSource(sourceName) {
  return await window.api.getSource(sourceName);
}

export async function saveDraft(slug, content) {
  const filename = slug.endsWith('.md') ? slug : `${slug}.md`;
  return await window.api.saveDraft({ filename, content });
}

export async function loadDraft(filename) {
  return await window.api.loadDraft(filename);
}

// Parse source seed references from the backlog's "Source seeds" field
// e.g. "2025-07-17-reflections.txt, writing inbox March 9 2022 (good faith), old blog 'none of my business'"
export function parseSourceSeeds(seedString) {
  if (!seedString) return [];
  return seedString.split(',').map(s => {
    const trimmed = s.trim();
    // Try to identify the source file name
    // Patterns: "filename.txt", "writing inbox Date (context)", "old blog 'title'", "twitter inbox Date (context)"
    let filename = null;
    let label = trimmed;

    // Direct file reference (has extension)
    const fileMatch = trimmed.match(/^([\w-]+\.\w+)/);
    if (fileMatch) {
      filename = fileMatch[1];
      label = fileMatch[1];
    }

    return { label, filename, raw: trimmed };
  });
}

// Generate a URL-safe slug from a title
export function slugify(title) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

// Generate a datetime-based filename like "2026-03-04-1256"
export function generateDateSlug() {
  const now = new Date();
  const y = now.getFullYear();
  const mo = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const h = String(now.getHours()).padStart(2, '0');
  const mi = String(now.getMinutes()).padStart(2, '0');
  return `${y}-${mo}-${d}-${h}${mi}`;
}

// Build frontmatter for a new draft, preserving full backlog context
export function buildFrontmatter(title, idea) {
  const now = new Date();
  const date = now.toISOString().split('T')[0];
  let fm = `---\ntitle: "${title}"\ndate: ${date}\nstatus: draft\n`;
  if (idea) {
    fm += `backlog_number: ${idea.number}\n`;
    if (idea.theme) fm += `theme: "${idea.theme}"\n`;
    if (idea.format) fm += `format: "${idea.format}"\n`;
    if (idea.pitch) fm += `pitch: "${idea.pitch}"\n`;
    if (idea.sourceSeeds) fm += `source_seeds: "${idea.sourceSeeds}"\n`;
  }
  fm += '---\n\n';
  return fm;
}
