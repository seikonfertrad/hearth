import { EditorView, keymap, placeholder } from '@codemirror/view';
import { EditorState } from '@codemirror/state';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { syntaxHighlighting, HighlightStyle } from '@codemirror/language';
import { tags } from '@lezer/highlight';

// Subtle markdown highlighting
const markdownHighlight = HighlightStyle.define([
  { tag: tags.heading1, fontWeight: '600', fontSize: '1.4em' },
  { tag: tags.heading2, fontWeight: '600', fontSize: '1.2em' },
  { tag: tags.heading3, fontWeight: '600', fontSize: '1.1em' },
  { tag: tags.strong, fontWeight: '600' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.link, textDecoration: 'none' },
  { tag: tags.url, opacity: '0.5' },
  { tag: tags.quote, opacity: '0.7', fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through', opacity: '0.5' },
  { tag: tags.processingInstruction, opacity: '0.4' }, // formatting chars like **, _
]);

let editorView = null;
let onChangeCallback = null;
let isDeletingConsequence = false;

export function createEditor(container, initialContent = '', onChange = null) {
  onChangeCallback = onChange;

  const updateListener = EditorView.updateListener.of((update) => {
    if (update.docChanged && onChangeCallback && !isDeletingConsequence) {
      onChangeCallback(update.state.doc.toString());
    }
  });

  const state = EditorState.create({
    doc: initialContent,
    extensions: [
      EditorView.lineWrapping,
      history(),
      markdown({ base: markdownLanguage }),
      syntaxHighlighting(markdownHighlight),
      // Block all text duplication:
      // - Shift+Alt+Down/Up = CodeMirror's copy line down/up
      // - Cmd+Shift+D = duplicate line
      // - Cmd+C = copy (disabled — use Cmd+X cut instead to move text)
      keymap.of([
        { key: 'Shift-Alt-ArrowDown', run: () => true },
        { key: 'Shift-Alt-ArrowUp', run: () => true },
        { key: 'Mod-Shift-d', run: () => true },
        { key: 'Mod-c', run: () => true },
        ...defaultKeymap,
        ...historyKeymap,
      ]),
      placeholder('Start writing...'),
      updateListener,
      EditorView.theme({
        '&': {
          height: '100%',
        },
        '.cm-scroller': {
          padding: '40px 60px',
          fontFamily: "'SF Mono', 'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace",
          fontSize: '16px',
          lineHeight: '1.7',
        },
        '.cm-content': {
          maxWidth: '720px',
          margin: '0 auto',
          caretColor: 'var(--accent)',
        },
        '.cm-gutters': {
          display: 'none',
        },
        '.cm-activeLine': {
          backgroundColor: 'transparent',
        },
        '&.cm-focused': {
          outline: 'none',
        },
        '.cm-selectionBackground': {
          backgroundColor: 'var(--selection) !important',
        },
        '.cm-cursor': {
          borderLeftColor: 'var(--accent)',
          borderLeftWidth: '2px',
        },
      }),
    ],
  });

  editorView = new EditorView({
    state,
    parent: container,
  });

  return editorView;
}

export function getEditorContent() {
  if (!editorView) return '';
  return editorView.state.doc.toString();
}

export function setEditorContent(content) {
  if (!editorView) return;
  editorView.dispatch({
    changes: {
      from: 0,
      to: editorView.state.doc.length,
      insert: content,
    },
  });
}

export function getWordCount() {
  if (!editorView) return 0;
  const text = editorView.state.doc.toString();
  // Strip frontmatter for word count
  const body = text.replace(/^---[\s\S]*?---\n?/, '');
  return body.trim().split(/\s+/).filter(Boolean).length;
}

// Delete the last character of the document (used by consequence mode)
// Respects frontmatter — won't delete into the --- block
export function deleteLastChar() {
  if (!editorView) return;
  const len = editorView.state.doc.length;
  if (len === 0) return;

  // Find end of frontmatter so we don't delete into it
  const text = editorView.state.doc.toString();
  const fmMatch = text.match(/^---[\s\S]*?---\n?/);
  const protectedEnd = fmMatch ? fmMatch[0].length : 0;

  if (len <= protectedEnd) return; // nothing left to delete beyond frontmatter

  // Flag so the change listener doesn't treat this as a user keystroke
  isDeletingConsequence = true;
  editorView.dispatch({
    changes: { from: len - 1, to: len },
  });
  isDeletingConsequence = false;
}

export function focusEditor() {
  if (editorView) editorView.focus();
}

export function destroyEditor() {
  if (editorView) {
    editorView.destroy();
    editorView = null;
  }
}
