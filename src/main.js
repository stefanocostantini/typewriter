// Typewriter — single-window Markdown writing app with PDF export.
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/400-italic.css';
import '@fontsource/ibm-plex-mono/700.css';
import '@fontsource/ibm-plex-mono/700-italic.css';
import '@fontsource-variable/inter';
import './styles.css';

import defaultCss from './default-style.css?raw';
import letterCss from './letter-style.css?raw';
import { createMarkdownEditor, createCssEditor, Vim } from './editor.js';
import { createPreview, printPdf, generatePdfBlob, documentTitle } from './render.js';

const $ = (sel) => document.querySelector(sel);

const STORE = {
  md: 'typewriter.markdown',
  css: 'typewriter.css',
  cssLetter: 'typewriter.css.letter',
  style: 'typewriter.style',
  focus: 'typewriter.focus',
  theme: 'typewriter.theme',
  vim: 'typewriter.vim',
};

const STYLE_PRESETS = {
  document: { label: 'Document', storageKey: STORE.css, defaultCss },
  letter: { label: 'Letter', storageKey: STORE.cssLetter, defaultCss: letterCss },
};

const SAMPLE = `# Hello, Typewriter

This is a *single-window* writing space. The Markdown stays right where you type it, styled as you go: **bold** is bold, _italic_ is italic, \`code\` looks like code and ~~mistakes~~ get struck through.

## Things to try

- [x] Write GitHub-flavored Markdown
- [ ] Press **Focus** to dim everything but the paragraph you're writing
- [ ] Switch to **PDF Style** to tweak how the export looks
- [ ] Hit ⌘P to export a PDF

> The first draft of anything is rubbish. Just keep typing.

### Shortcuts

| Action        | Keys  |
| ------------- | ----- |
| Bold / Italic | ⌘B ⌘I |
| Link          | ⌘K    |
| Export PDF    | ⌘P    |
| Save .md      | ⌘S    |

\`\`\`js
const draft = write();
export(draft, 'pdf');
\`\`\`

Read more about GFM at https://github.github.com/gfm/
`;

const els = {
  segs: [...document.querySelectorAll('.seg')],
  indicator: $('.seg-indicator'),
  styleTabs: [...document.querySelectorAll('.style-tab')],
  writeView: $('#write-view'),
  styleView: $('#style-view'),
  btnNew: $('#btn-new'),
  btnFocus: $('#btn-focus'),
  btnVim: $('#btn-vim'),
  btnTheme: $('#btn-theme'),
  btnReset: $('#btn-reset-style'),
  btnOpen: $('#btn-open'),
  btnSave: $('#btn-save'),
  btnPdf: $('#btn-pdf'),
  fileInput: $('#file-input'),
  count: $('#status-count'),
  vimMode: $('#status-vim'),
  saved: $('#status-saved'),
  printFrame: $('#print-frame'),
  drop: $('#drop-overlay'),
  toast: $('#toast'),
};

/* ---------- State ---------- */

let view = 'write';
const compactViewport = window.matchMedia('(max-width: 760px), (max-width: 1024px) and (orientation: portrait), (max-height: 500px)');
let focusMode = localStorage.getItem(STORE.focus) === '1';
let vimEnabled = localStorage.getItem(STORE.vim) === '1';
const vimModes = { write: null, style: null }; // current vim mode per editor

const mdEditor = createMarkdownEditor($('#md-editor'), {
  doc: localStorage.getItem(STORE.md) ?? SAMPLE,
  onChange: () => { scheduleSave(); updateCount(); markTyping(); },
  onVimModeChange: (mode) => { vimModes.write = mode; updateVimStatus(); },
});

function getInitialCss(presetKey) {
  const preset = STYLE_PRESETS[presetKey];
  const saved = localStorage.getItem(preset.storageKey);
  if (!saved) return preset.defaultCss;
  if (saved.includes('margin: 22mm 20mm 24mm;')) {
    const updated = saved.replace('margin: 22mm 20mm 24mm;', 'margin: 0;');
    try { localStorage.setItem(preset.storageKey, updated); } catch {}
    return updated;
  }
  return saved;
}

let activeStyle = STYLE_PRESETS[localStorage.getItem(STORE.style)] ? localStorage.getItem(STORE.style) : 'document';
const styles = {
  document: getInitialCss('document'),
  letter: getInitialCss('letter'),
};
let isSwitchingStyle = false;

const cssEditor = createCssEditor($('#css-editor'), {
  doc: styles[activeStyle],
  onChange: () => {
    styles[activeStyle] = cssEditor.getValue();
    if (!isSwitchingStyle) {
      scheduleSave();
      schedulePreview();
      updateCount();
    }
  },
  onVimModeChange: (mode) => { vimModes.style = mode; updateVimStatus(); },
});

const preview = createPreview($('#style-preview'));

/* ---------- Views ---------- */

function setView(next) {
  view = next;
  document.body.dataset.view = next;
  els.segs.forEach((s) => {
    const on = s.dataset.view === next;
    s.classList.toggle('is-active', on);
    s.setAttribute('aria-selected', String(on));
  });
  els.writeView.hidden = next !== 'write';
  els.styleView.hidden = next !== 'style';
  moveIndicator();
  updateCount();
  updateVimStatus();
  if (next === 'style') {
    schedulePreview();
    cssEditor.view.requestMeasure();
    cssEditor.focus();
  } else {
    mdEditor.view.requestMeasure();
    mdEditor.focus();
  }
}

function moveIndicator() {
  const active = els.segs.find((s) => s.classList.contains('is-active'));
  els.indicator.style.width = `${active.offsetWidth}px`;
  els.indicator.style.transform = `translateX(${active.offsetLeft - 3}px)`;
}

let previewRaf = 0;
function schedulePreview() {
  if (view !== 'style') return;
  cancelAnimationFrame(previewRaf);
  previewRaf = requestAnimationFrame(() =>
    preview.update({ css: cssEditor.getValue(), markdown: mdEditor.getValue() })
  );
}

function setStylePreset(next) {
  if (!STYLE_PRESETS[next]) return;
  styles[activeStyle] = cssEditor.getValue();
  try {
    localStorage.setItem(STYLE_PRESETS[activeStyle].storageKey, styles[activeStyle]);
    localStorage.setItem(STORE.style, next);
  } catch {}
  activeStyle = next;
  els.styleTabs.forEach((tab) => {
    const on = tab.dataset.style === next;
    tab.classList.toggle('is-active', on);
    tab.setAttribute('aria-selected', String(on));
  });
  if (cssEditor.getValue() !== styles[next]) {
    isSwitchingStyle = true;
    cssEditor.setValue(styles[next]);
    isSwitchingStyle = false;
  }
  schedulePreview();
  updateCount();
}

function setFocusMode(on, { persist = true } = {}) {
  focusMode = on;
  els.btnFocus.setAttribute('aria-pressed', String(on));
  mdEditor.setFocusMode(on && !compactViewport.matches);
  if (persist) {
    try { localStorage.setItem(STORE.focus, on ? '1' : '0'); } catch {}
  }
}

/* ---------- Vim ---------- */

function setVimEnabled(on, { persist = true } = {}) {
  vimEnabled = on;
  els.btnVim.setAttribute('aria-pressed', String(on));
  const active = on && !compactViewport.matches;
  mdEditor.setVimMode(active);
  cssEditor.setVimMode(active);
  if (persist) {
    try { localStorage.setItem(STORE.vim, on ? '1' : '0'); } catch {}
  }
}

function updateVimStatus() {
  const mode = vimModes[view];
  els.vimMode.hidden = !mode;
  if (!mode) return;
  els.vimMode.textContent = `-- ${mode.toUpperCase()} --`;
  els.vimMode.dataset.mode = mode.split(' ')[0];
}

// :w saves, :wq / :x save too (there's nothing to quit), :q is a no-op.
Vim.defineEx('write', 'w', () => save());
Vim.defineEx('wq', 'wq', () => save());
Vim.defineEx('xit', 'x', () => save());
Vim.defineEx('quit', 'q', () => {});

/* ---------- Theme ---------- */

// 'system' follows the OS; 'light' / 'dark' pin it (see :root[data-theme] in styles.css).
const THEMES = {
  system: {
    label: 'Theme: System',
    bar: null,
    icon: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" stroke="none"/>',
  },
  light: {
    label: 'Theme: Light',
    bar: '#f7f6f2',
    icon: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  },
  dark: {
    label: 'Theme: Dark',
    bar: '#18191d',
    icon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  },
};
const THEME_ORDER = ['system', 'light', 'dark'];
const themeMetas = [...document.querySelectorAll('meta[name="theme-color"]')]
  .map((m) => ({ el: m, original: m.content }));

let theme = THEMES[localStorage.getItem(STORE.theme)] ? localStorage.getItem(STORE.theme) : 'system';

function setTheme(next) {
  theme = next;
  const t = THEMES[next];
  if (next === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = next;
  themeMetas.forEach(({ el, original }) => { el.content = t.bar ?? original; });
  els.btnTheme.innerHTML =
    `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${t.icon}</svg>`;
  const nextLabel = THEMES[THEME_ORDER[(THEME_ORDER.indexOf(next) + 1) % THEME_ORDER.length]].label.replace('Theme: ', '');
  els.btnTheme.title = `${t.label} (click for ${nextLabel})`;
  els.btnTheme.setAttribute('aria-label', t.label);
  try {
    if (next === 'system') localStorage.removeItem(STORE.theme);
    else localStorage.setItem(STORE.theme, next);
  } catch {}
}

function cycleTheme() {
  setTheme(THEME_ORDER[(THEME_ORDER.indexOf(theme) + 1) % THEME_ORDER.length]);
  toast(THEMES[theme].label);
}

/* ---------- Status ---------- */

function updateCount() {
  if (view === 'write') {
    const text = mdEditor.getValue().trim();
    const words = text ? text.split(/\s+/).length : 0;
    els.count.textContent = `${words.toLocaleString()} words · ${Math.max(1, Math.round(words / 230))} min read`;
  } else {
    els.count.textContent = `${cssEditor.view.state.doc.lines} lines of CSS`;
  }
}

let saveTimer = 0;
const AUTOSAVE_INACTIVITY_MS = 2000; // 2 seconds of inactivity
let fileHandle = null;
let isDirty = false;

/* ---------- IndexedDB File Handle Storage ---------- */

const DB_NAME = 'typewriter_db';
const DB_STORE = 'handles';
const HANDLE_KEY = 'active_file_handle';

function openDatabase() {
  return new Promise((resolve) => {
    if (!('indexedDB' in window)) return resolve(null);
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(DB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

async function storeFileHandle(handle) {
  try {
    const db = await openDatabase();
    if (!db) return;
    const tx = db.transaction(DB_STORE, 'readwrite');
    if (handle) {
      tx.objectStore(DB_STORE).put(handle, HANDLE_KEY);
    } else {
      tx.objectStore(DB_STORE).delete(HANDLE_KEY);
    }
  } catch (err) {
    console.warn('Could not store file handle in IndexedDB', err);
  }
}

async function getStoredFileHandle() {
  try {
    const db = await openDatabase();
    if (!db) return null;
    return new Promise((resolve) => {
      const tx = db.transaction(DB_STORE, 'readonly');
      const req = tx.objectStore(DB_STORE).get(HANDLE_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch (err) {
    return null;
  }
}

/* ---------- Permission Helpers ---------- */

async function verifyPermission(handle, readWrite = true) {
  if (!handle || typeof handle.queryPermission !== 'function') return false;
  const options = readWrite ? { mode: 'readwrite' } : { mode: 'read' };
  try {
    if ((await handle.queryPermission(options)) === 'granted') {
      return true;
    }
    if (typeof handle.requestPermission === 'function') {
      if ((await handle.requestPermission(options)) === 'granted') {
        return true;
      }
    }
  } catch (err) {
    console.warn('Permission query/request failed', err);
  }
  return false;
}

/* ---------- Save & Auto-Save ---------- */

function scheduleSave() {
  isDirty = true;
  els.saved.textContent = fileHandle ? `Editing ${fileHandle.name}…` : 'Editing…';
  els.saved.classList.add('dirty');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(performAutoSave, AUTOSAVE_INACTIVITY_MS);
}

async function performAutoSave() {
  document.body.classList.remove('is-typing');
  const mdText = mdEditor.getValue();
  styles[activeStyle] = cssEditor.getValue();

  // 1. Always keep browser storage (localStorage) in sync as a fallback
  try {
    localStorage.setItem(STORE.md, mdText);
    localStorage.setItem(STORE.css, styles.document);
    localStorage.setItem(STORE.cssLetter, styles.letter);
    localStorage.setItem(STORE.style, activeStyle);
  } catch (err) {
    console.warn('localStorage save failed', err);
  }

  // 2. If a local file is linked via File System Access API, write straight to it
  if (fileHandle) {
    try {
      // In background timers, Chrome requires permission to already be granted (cannot prompt without user gesture)
      let hasWritePerm = false;
      if (typeof fileHandle.queryPermission === 'function') {
        hasWritePerm = (await fileHandle.queryPermission({ mode: 'readwrite' })) === 'granted';
      } else {
        hasWritePerm = true;
      }

      if (hasWritePerm) {
        const writable = await fileHandle.createWritable();
        await writable.write(mdText);
        await writable.close();
        isDirty = false;
        const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        els.saved.textContent = `Auto-saved to ${fileHandle.name} (${timeStr})`;
        els.saved.classList.remove('dirty');
        return;
      } else {
        const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        els.saved.textContent = `Saved in browser (${timeStr}) · Press ⌘S to sync ${fileHandle.name}`;
        return;
      }
    } catch (err) {
      console.warn('File handle auto-save failed', err);
      const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      els.saved.textContent = `Saved in browser (${timeStr}) · Press ⌘S to sync`;
      return;
    }
  }

  // If no file handle is linked yet, it is saved in browser storage
  const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  els.saved.textContent = `Saved in browser (${timeStr})`;
  els.saved.classList.remove('dirty');
}

// Hide the toolbar while typing, like iA Writer; it returns on mouse move.
function markTyping() {
  if (view === 'write') document.body.classList.add('is-typing');
}
window.addEventListener('mousemove', (e) => {
  if (Math.abs(e.movementX) + Math.abs(e.movementY) > 2) document.body.classList.remove('is-typing');
});

/* ---------- Files ---------- */

async function download(filename, text, type) {
  const blob = new Blob([text], { type });
  const file = new File([blob], filename, { type });

  // On iOS / iPadOS and mobile standalone PWAs, <a download> is ignored by WebKit.
  // navigator.share opens the native iOS Share Sheet ("Save to Files").
  const isMobileOrStandalone =
    /iPad|iPhone|iPod|Android/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ||
    ('standalone' in navigator && navigator.standalone) ||
    window.matchMedia('(display-mode: standalone)').matches;

  if (isMobileOrStandalone && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        files: [file],
        title: filename,
      });
      return;
    } catch (err) {
      if (err.name === 'AbortError') return; // User closed the share sheet
      console.warn('navigator.share failed, falling back to download link', err);
    }
  }

  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(blob),
    download: filename,
  });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function newDocument() {
  const currentText = mdEditor.getValue().trim();
  if (currentText.length > 0 && isDirty) {
    const ok = window.confirm('You have unsaved changes. Discard them and start a new document?');
    if (!ok) return;
  }
  fileHandle = null;
  await storeFileHandle(null);
  mdEditor.setValue('');
  isDirty = false;
  try {
    localStorage.setItem(STORE.md, '');
  } catch {}
  updateCount();
  els.saved.textContent = 'New document';
  els.saved.classList.remove('dirty');
  toast('New document created');
  mdEditor.focus();
}

async function save(options = {}) {
  const forceSaveAs = options.saveAs === true;

  if (view === 'style') {
    const cssText = cssEditor.getValue();
    styles[activeStyle] = cssText;
    try {
      localStorage.setItem(STYLE_PRESETS[activeStyle].storageKey, cssText);
      localStorage.setItem(STORE.style, activeStyle);
    } catch {}
    const filename = `typewriter-${activeStyle}.css`;
    if ('showSaveFilePicker' in window) {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: filename,
          types: [{
            description: 'CSS Stylesheet',
            accept: { 'text/css': ['.css'] },
          }],
        });
        const writable = await handle.createWritable();
        await writable.write(cssText);
        await writable.close();
        toast(`Saved to ${handle.name}`);
        return;
      } catch (err) {
        if (err.name === 'AbortError') return;
      }
    }
    await download(filename, cssText, 'text/css');
    toast('Saved style');
    return;
  }

  const text = mdEditor.getValue();

  // If we already have a linked file and not forcing Save As, write to it
  if (fileHandle && !forceSaveAs) {
    try {
      const hasPerm = await verifyPermission(fileHandle, true);
      if (hasPerm) {
        const writable = await fileHandle.createWritable();
        await writable.write(text);
        await writable.close();
        isDirty = false;
        toast(`Saved to ${fileHandle.name}`);
        const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        els.saved.textContent = `Saved to ${fileHandle.name} (${timeStr})`;
        els.saved.classList.remove('dirty');
        return;
      }
    } catch (err) {
      console.warn('Saving to existing handle failed, falling back to picker', err);
    }
  }

  // Modern File System Access API (Chrome, Edge, Opera)
  if ('showSaveFilePicker' in window) {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: `${documentTitle(text)}.md`,
        types: [{
          description: 'Markdown File',
          accept: { 'text/markdown': ['.md', '.markdown'] },
        }],
      });
      fileHandle = handle;
      await storeFileHandle(handle);
      const writable = await fileHandle.createWritable();
      await writable.write(text);
      await writable.close();
      isDirty = false;
      toast(`Saved to ${fileHandle.name}`);
      const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      els.saved.textContent = `Saved to ${fileHandle.name} (${timeStr})`;
      els.saved.classList.remove('dirty');
      return;
    } catch (err) {
      if (err.name === 'AbortError') return; // User canceled the picker
      console.warn('showSaveFilePicker failed, falling back to download', err);
    }
  }

  // Fallback download / share (iOS PWA, Safari, Firefox, or unsupported contexts)
  await download(`${documentTitle(text)}.md`, text, 'text/markdown');
  isDirty = false;
  toast('Saved .md');
  const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  els.saved.textContent = `Downloaded .md (${timeStr})`;
  els.saved.classList.remove('dirty');
}

async function loadFromHandle(handle) {
  if (!handle) return;
  try {
    const file = await handle.getFile();
    const text = await file.text();
    const isCss = /\.css$/i.test(file.name);

    if (isCss) {
      cssEditor.setValue(text);
      setView('style');
      toast(`Opened ${file.name}`);
      els.saved.textContent = `Loaded ${file.name} (style)`;
      els.saved.classList.remove('dirty');
    } else {
      if (isDirty && mdEditor.getValue().trim().length > 0) {
        const ok = window.confirm('You have unsaved changes. Discard them and open this file?');
        if (!ok) return;
      }
      fileHandle = handle;
      await storeFileHandle(handle);
      mdEditor.setValue(text);
      isDirty = false;
      setView('write');

      // Request write permission during this user gesture so autosave can write directly to disk
      const canWrite = await verifyPermission(handle, true);
      toast(`Opened ${file.name}`);
      els.saved.textContent = canWrite
        ? `Linked to ${file.name}`
        : `Opened ${file.name} (read-only · ⌘S to sync)`;
      els.saved.classList.remove('dirty');
    }
  } catch (err) {
    console.error('Failed to load file handle', err);
    toast('Failed to open file');
  }
}

async function openFile() {
  // Try modern File System Access API first
  if ('showOpenFilePicker' in window) {
    try {
      const [handle] = await window.showOpenFilePicker({
        types: [{
          description: 'Markdown or CSS Files',
          accept: {
            'text/markdown': ['.md', '.markdown'],
            'text/plain': ['.txt'],
            'text/css': ['.css'],
          },
        }],
      });
      await loadFromHandle(handle);
      return;
    } catch (err) {
      if (err.name === 'AbortError') return; // User canceled picker
      console.warn('showOpenFilePicker failed, falling back to input', err);
    }
  }

  // Fallback to hidden file input
  els.fileInput.click();
}

async function loadFromFileInput(file) {
  if (!file) return;
  const text = await file.text();
  const isCss = /\.css$/i.test(file.name) || file.type === 'text/css';
  if (isCss) {
    cssEditor.setValue(text);
    setView('style');
  } else {
    if (isDirty && mdEditor.getValue().trim().length > 0) {
      const ok = window.confirm('You have unsaved changes. Discard them and open this file?');
      if (!ok) return;
    }
    fileHandle = null;
    await storeFileHandle(null);
    mdEditor.setValue(text);
    isDirty = false;
    setView('write');
  }
  toast(`Opened ${file.name}`);
  els.saved.textContent = `Opened ${file.name}`;
  els.saved.classList.remove('dirty');
}

let pdfBusy = false;

async function exportPdf() {
  if (pdfBusy) return;
  const isIOS =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone =
    ('standalone' in navigator && navigator.standalone) ||
    window.matchMedia('(display-mode: standalone)').matches;
  const css = cssEditor.getValue();
  const markdown = mdEditor.getValue();

  // iOS home-screen app: window.print() is unreliable there, so build the PDF ourselves
  // (keeping the full stylesheet) and hand it to the native Share Sheet.
  if (isIOS && isStandalone) {
    pdfBusy = true;
    try {
      await sharePdf({ css, markdown });
      return;
    } catch (err) {
      console.error('Client-side PDF generation failed, falling back to print dialog', err);
      toast('PDF generation failed, opening print dialog…');
    } finally {
      pdfBusy = false;
    }
  }

  // Everywhere else (incl. iOS Safari) the native print pipeline gives the best result:
  // full CSS support, vector text, selectable/searchable PDF.
  toast(isIOS
    ? 'Tap Share (↑) in the print options to save the PDF'
    : 'Choose “Save as PDF” in the print dialog');
  await printPdf(els.printFrame, { css, markdown });
}

async function sharePdf({ css, markdown }) {
  toast('Generating PDF…', { duration: 0 });
  const filename = `${documentTitle(markdown)}.pdf`;
  const blob = await generatePdfBlob({ title: filename, css, markdown });
  const file = new File([blob], filename, { type: 'application/pdf' });

  if (navigator.canShare?.({ files: [file] })) {
    const share = async () => {
      try {
        // No `title`/`text`: on iOS those get shared as an extra text item next to the file.
        await navigator.share({ files: [file] });
        toast('PDF ready');
      } catch (err) {
        if (err.name === 'AbortError') return; // user closed the sheet
        // WebKit only allows share() shortly after a tap. Generating the PDF can take
        // longer than that, so ask for one more tap to open the sheet.
        if (err.name === 'NotAllowedError') {
          toast('PDF ready', { action: { label: 'Share PDF', onClick: share }, duration: 0 });
          return;
        }
        throw err;
      }
    };
    await share();
    return;
  }

  // No file sharing available: offer a link the user taps to open the PDF viewer.
  // (Opening it programmatically after an await is blocked as a popup.)
  const url = URL.createObjectURL(blob);
  toast('PDF ready', {
    action: { label: 'Open PDF', href: url, onClick: () => setTimeout(() => URL.revokeObjectURL(url), 60_000) },
    duration: 0,
  });
}

/* ---------- Toast ---------- */

let toastTimer = 0;
/**
 * Show a toast. `duration: 0` keeps it up until replaced.
 * `action: { label, onClick, href }` adds a tappable button (or link, if `href` is given).
 */
function toast(msg, { action = null, duration = action ? 15000 : 2600 } = {}) {
  els.toast.textContent = msg;
  els.toast.classList.toggle('has-action', !!action);
  if (action) {
    const btn = document.createElement(action.href ? 'a' : 'button');
    btn.className = 'toast-action';
    btn.textContent = action.label;
    if (action.href) Object.assign(btn, { href: action.href, target: '_blank', rel: 'noopener' });
    btn.addEventListener('click', () => {
      els.toast.classList.remove('show');
      action.onClick?.();
    }, { once: true });
    els.toast.append(btn);
  }
  els.toast.classList.add('show');
  clearTimeout(toastTimer);
  if (duration > 0) toastTimer = setTimeout(() => els.toast.classList.remove('show'), duration);
}

/* ---------- Wiring ---------- */

els.segs.forEach((s) => s.addEventListener('click', () => setView(s.dataset.view)));
els.styleTabs.forEach((tab) => tab.addEventListener('click', () => setStylePreset(tab.dataset.style)));
window.addEventListener('resize', moveIndicator);
compactViewport.addEventListener('change', () => {
  setFocusMode(focusMode, { persist: false });
  setVimEnabled(vimEnabled, { persist: false });
  moveIndicator();
});

els.btnNew.addEventListener('click', newDocument);
els.btnFocus.addEventListener('click', () => { setFocusMode(!focusMode); mdEditor.focus(); });
els.btnVim.addEventListener('click', () => {
  setVimEnabled(!vimEnabled);
  toast(vimEnabled ? 'Vim keybindings on' : 'Vim keybindings off');
  (view === 'style' ? cssEditor : mdEditor).focus();
});
els.btnTheme.addEventListener('click', cycleTheme);
els.btnPdf.addEventListener('click', exportPdf);
els.btnSave.addEventListener('click', () => save());
els.btnOpen.addEventListener('click', openFile);
els.fileInput.addEventListener('change', () => { loadFromFileInput(els.fileInput.files[0]); els.fileInput.value = ''; });
els.btnReset.addEventListener('click', () => {
  const preset = STYLE_PRESETS[activeStyle];
  if (!confirm(`Replace the ${preset.label} stylesheet with its default?`)) return;
  styles[activeStyle] = preset.defaultCss;
  cssEditor.setValue(styles[activeStyle]);
  try { localStorage.setItem(preset.storageKey, styles[activeStyle]); } catch {}
  toast(`${preset.label} style restored`);
});

// Click statusbar indicator to save/sync
els.saved.style.cursor = 'pointer';
els.saved.title = 'Click to save or sync';
els.saved.addEventListener('click', () => save());

// Warn on browser tab close/reload if there are unsaved changes
window.addEventListener('beforeunload', (e) => {
  if (isDirty && mdEditor.getValue().trim().length > 0) {
    e.preventDefault();
    e.returnValue = '';
  }
});

document.addEventListener('keydown', (e) => {
  // With vim on (on a Mac), leave Ctrl-<key> to vim (Ctrl-O, Ctrl-D, Ctrl-V …); app shortcuts stay on ⌘.
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
  const mod = (vimEnabled && !compactViewport.matches) && isMac ? e.metaKey : e.metaKey || e.ctrlKey;
  if (!mod) return;
  const k = e.key.toLowerCase();
  if (k === 'n' && !e.shiftKey && !e.altKey) { e.preventDefault(); newDocument(); }
  else if (k === 'p') { e.preventDefault(); exportPdf(); }
  else if (k === 's') {
    e.preventDefault();
    if (e.shiftKey) {
      save({ saveAs: true });
    } else {
      save();
    }
  }
  else if (k === 'o') { e.preventDefault(); openFile(); }
  else if (k === 'f' && e.shiftKey) {
    e.preventDefault();
    if (!compactViewport.matches) setFocusMode(!focusMode);
  }
  else if (k === '1') { e.preventDefault(); setView('write'); }
  else if (k === '2') { e.preventDefault(); setView('style'); }
});

let dragDepth = 0;
window.addEventListener('dragenter', (e) => { e.preventDefault(); dragDepth++; els.drop.hidden = false; });
window.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; els.drop.hidden = true; } });
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', async (e) => {
  e.preventDefault();
  dragDepth = 0;
  els.drop.hidden = true;

  // Modern browsers support getting a FileSystemFileHandle directly from drag-and-drop
  const item = e.dataTransfer.items?.[0];
  if (item && 'getAsFileSystemHandle' in item) {
    try {
      const handle = await item.getAsFileSystemHandle();
      if (handle && handle.kind === 'file') {
        await loadFromHandle(handle);
        return;
      }
    } catch (err) {
      console.warn('getAsFileSystemHandle failed, falling back to file input', err);
    }
  }

  const file = e.dataTransfer.files?.[0];
  if (file) {
    await loadFromFileInput(file);
  }
});

/* ---------- Boot ---------- */

setView('write');
setStylePreset(activeStyle);
setFocusMode(focusMode);
setVimEnabled(vimEnabled);
setTheme(theme);
document.fonts.ready.then(() => { moveIndicator(); mdEditor.view.requestMeasure(); });

// Restore linked file handle from IndexedDB if available
getStoredFileHandle().then(async (handle) => {
  if (!handle) return;
  try {
    await handle.getFile();
    fileHandle = handle;
    const perm = typeof handle.queryPermission === 'function'
      ? await handle.queryPermission({ mode: 'readwrite' })
      : 'prompt';
    if (perm === 'granted') {
      els.saved.textContent = `Linked to ${handle.name}`;
    } else {
      els.saved.textContent = `Linked to ${handle.name} (⌘S to sync)`;
    }
  } catch (err) {
    console.warn('Stored file handle is no longer accessible', err);
    fileHandle = null;
    await storeFileHandle(null);
  }
});

if ('serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('SW registration failed', err));
  } else {
    // In development, make sure no service worker serves stale files.
    navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => r.unregister()));
  }
}

