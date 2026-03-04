# Hearth

<p align="center">
  <img src="assets/icon.png" width="128" height="128" alt="Hearth icon">
</p>

<p align="center">
  <em>Tend the fire. Write or it dies.</em>
</p>

A distraction-free writing app that locks you into fullscreen kiosk mode — hiding the dock, menu bar, Cmd+Tab, and Force Quit — so the only thing left is you and your words.

## Features

**Kiosk mode** — Electron's kiosk mode sets macOS `NSApplicationPresentationOptions` to hide everything. No escape until you hit your goal.

**Consequence mode** — Enable it and your text starts disappearing if you stop typing. Deletion accelerates the longer you're idle: gentle at first, then shredding. Type anything to stop it instantly.

**Writing outline panel** — Select a blog post idea from your backlog and get a read-only reference panel with the pitch, source seeds (expandable), and theme context. Collapsible with Cmd+\\.

**Session goals** — Word count target, time limit, or free mode. The app tracks progress and notifies you when you're done. "Keep Writing" extends the session.

**Markdown editor** — CodeMirror 6 with subtle syntax highlighting, monospace font, and a focused 720px content column. Auto-saves every 10 seconds.

**Anti-cheat** — Copy (Cmd+C) is disabled. You can cut and paste (move text around) but can't duplicate to inflate the word count.

**Dark and light themes** — Toggle with a button in the top bar.

## Setup

Hearth reads from and writes to a `blog-writing/` directory (configurable in `main.js`):

```
blog-writing/
├── ideas/_backlog.md    # Blog post ideas (parsed into the idea picker)
├── themes/*.md          # Theme files (shown in the outline panel)
├── sources/**/*         # Source material (loaded on demand)
└── drafts/              # Where your drafts are saved
```

### Backlog format

Each idea in `_backlog.md` should follow this pattern:

```markdown
### 1. Title
- **Pitch**: One-sentence description
- **Source seeds**: file1.txt, file2.txt
- **Format**: Essay/Polemic/Personal essay
- **Theme**: Theme Name
- **Status**: seed/outlined/drafting/ready
- **Notes**: Additional context
```

## Install

### From source

```bash
git clone https://github.com/seikonfertrad/hearth.git
cd hearth
npm install
npm start
```

### Development mode

Runs fullscreen but doesn't lock kiosk (so you can Cmd+Tab out):

```bash
npm run dev
```

### Build distributable

```bash
npm run dist
```

Creates a `.dmg` in the `dist/` folder.

## Keyboard shortcuts

| Shortcut | Action |
|----------|--------|
| Cmd+\\ | Toggle outline panel |
| Cmd+S | Manual save |
| Cmd+X | Cut text |
| Cmd+V | Paste text |

Blocked during sessions: Cmd+C (copy), Cmd+R (reload), Cmd+Q (quit), Cmd+W (close), Cmd+Tab (switch app).

## How drafts are saved

Drafts auto-save to `blog-writing/drafts/` as markdown files named by date and time (e.g., `2026-03-04-1430.md`). Each draft includes frontmatter with the title, date, status, and — if started from a backlog idea — the theme, format, pitch, and source seeds.

## License

MIT
