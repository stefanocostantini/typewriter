// Standard PDF formatting controls (dropdowns and sliders) synced with the stylesheet.

const TEXT_FONTS = [
  { label: 'Iowan Old Style (Serif)', value: '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif' },
  { label: 'Charter (Serif)', value: '"Charter", "Bitstream Charter", Georgia, serif' },
  { label: 'Georgia (Serif)', value: 'Georgia, "Times New Roman", serif' },
  { label: 'Baskerville (Serif)', value: '"Baskerville", "Times New Roman", serif' },
  { label: 'Times New Roman (Serif)', value: '"Times New Roman", Times, serif' },
  { label: 'Avenir Next (Sans)', value: '"Avenir Next", "Helvetica Neue", Helvetica, Arial, sans-serif' },
  { label: 'Helvetica Neue (Sans)', value: '"Helvetica Neue", Helvetica, Arial, sans-serif' },
  { label: 'System Sans', value: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' },
  { label: 'SF Mono / Menlo (Mono)', value: '"SF Mono", Menlo, Monaco, Consolas, monospace' },
];

const CODE_FONTS = [
  { label: 'JetBrains / SF Mono', value: '"JetBrains Mono", "SF Mono", Menlo, Consolas, monospace' },
  { label: 'SF Mono / Menlo', value: '"SF Mono", Menlo, Monaco, Consolas, monospace' },
  { label: 'Courier New', value: '"Courier New", Courier, monospace' },
  { label: 'System Monospace', value: 'ui-monospace, monospace' },
];

const SECTIONS = [
  {
    title: 'Body',
    controls: [
      { id: 'body-font', label: 'Typeface', type: 'select', cssVar: '--body-font', options: TEXT_FONTS, fallback: TEXT_FONTS[0].value },
      { id: 'body-size', label: 'Font size', type: 'range', cssVar: '--body-size', min: 8, max: 16, step: 0.5, unit: 'pt', fallback: 11 },
      { id: 'body-leading', label: 'Line spacing', type: 'range', cssVar: '--body-leading', min: 1.2, max: 2.2, step: 0.05, unit: '', fallback: 1.6 },
    ],
  },
  {
    title: 'Headings',
    controls: [
      { id: 'heading-font', label: 'Typeface', type: 'select', cssVar: '--heading-font', options: TEXT_FONTS, fallback: TEXT_FONTS[5].value },
      { id: 'heading-size', label: 'Font size', type: 'range', cssVar: '--heading-size', min: 14, max: 34, step: 1, unit: 'pt', fallback: 23 },
      { id: 'heading-leading', label: 'Line spacing', type: 'range', cssVar: '--heading-leading', min: 1.0, max: 1.6, step: 0.05, unit: '', fallback: 1.25 },
    ],
  },
  {
    title: 'Quotes',
    controls: [
      { id: 'quote-font', label: 'Typeface', type: 'select', cssVar: '--quote-font', options: TEXT_FONTS, fallback: TEXT_FONTS[0].value },
      { id: 'quote-size', label: 'Font size', type: 'range', cssVar: '--quote-size', min: 8, max: 16, step: 0.5, unit: 'pt', fallback: 11 },
      { id: 'quote-leading', label: 'Line spacing', type: 'range', cssVar: '--quote-leading', min: 1.2, max: 2.2, step: 0.05, unit: '', fallback: 1.6 },
    ],
  },
  {
    title: 'Code',
    controls: [
      { id: 'code-font', label: 'Typeface', type: 'select', cssVar: '--code-font', options: CODE_FONTS, fallback: CODE_FONTS[0].value },
      { id: 'code-size', label: 'Font size', type: 'range', cssVar: '--code-size', min: 7, max: 14, step: 0.5, unit: 'pt', fallback: 9.5 },
      { id: 'code-leading', label: 'Line spacing', type: 'range', cssVar: '--code-leading', min: 1.1, max: 2.0, step: 0.05, unit: '', fallback: 1.5 },
    ],
  },
  {
    title: 'Margins',
    controls: [
      { id: 'margin-y', label: 'Top & Bottom', type: 'range', cssVar: '--margin-y', min: 10, max: 40, step: 2, unit: 'mm', fallback: 22 },
      { id: 'margin-x', label: 'Left & Right', type: 'range', cssVar: '--margin-x', min: 10, max: 40, step: 2, unit: 'mm', fallback: 20 },
    ],
  },
];

const ALL_CONTROLS = SECTIONS.flatMap((s) => s.controls);
const FORMAT_BLOCK_RE = /\n?\/\* @typewriter-format \*\/[\s\S]*?\/\* @end-typewriter-format \*\//;

function normalizeFont(str) {
  return str.replace(/\s+/g, ' ').replace(/'/g, '"').trim();
}

function readVarFromCss(css, varName) {
  const re = new RegExp(`${varName}\\s*:\\s*([^;]+);`);
  const m = css.match(re);
  return m ? m[1].trim() : null;
}

function formatReadout(num, unit) {
  const clean = Number.isInteger(num) ? String(num) : String(parseFloat(num.toFixed(2)));
  return unit ? `${clean} ${unit}` : clean;
}

function buildFallbackBlock(values) {
  return [
    '/* @typewriter-format */',
    ':root {',
    ...ALL_CONTROLS.map((c) => `  ${c.cssVar}: ${values[c.cssVar]};`),
    '}',
    '.doc { font-family: var(--body-font); font-size: var(--body-size); line-height: var(--body-leading); }',
    '.doc h1, .doc h2, .doc h3, .doc h4, .doc h5, .doc h6, .doc th { font-family: var(--heading-font); line-height: var(--heading-leading); }',
    '.doc h1 { font-size: var(--heading-size); }',
    '.doc h2 { font-size: calc(var(--heading-size) * 0.7); }',
    '.doc h3 { font-size: calc(var(--heading-size) * 0.56); }',
    '.doc h4, .doc h5, .doc h6 { font-size: calc(var(--heading-size) * 0.48); }',
    '.doc blockquote { font-family: var(--quote-font); font-size: var(--quote-size); line-height: var(--quote-leading); }',
    '.doc code, .doc pre { font-family: var(--code-font); font-size: var(--code-size); }',
    '.doc pre { line-height: var(--code-leading); }',
    '@media print { body { padding: var(--margin-y) var(--margin-x); } }',
    '/* @end-typewriter-format */',
  ].join('\n');
}

function applyVarToCss(css, varName, rawValue, allValues) {
  const varDeclRe = new RegExp(`(${varName}\\s*:\\s*)([^;]+)(;)`);
  // If the stylesheet already wires up the variable, update its declaration in place.
  if (css.includes(`var(${varName})`) && varDeclRe.test(css)) {
    return css.replace(varDeclRe, `$1${rawValue}$3`);
  }
  // Otherwise (legacy saved CSS or imported custom CSS), maintain a clean format override block at the end.
  const block = buildFallbackBlock(allValues);
  if (FORMAT_BLOCK_RE.test(css)) {
    return css.replace(FORMAT_BLOCK_RE, `\n${block}`);
  }
  return `${css.trimEnd()}\n\n${block}\n`;
}

export function createStyleControls(container, { getCss, onCssChange }) {
  const bindings = new Map();

  container.textContent = '';

  for (const section of SECTIONS) {
    const group = document.createElement('div');
    group.className = 'style-group';

    const heading = document.createElement('div');
    heading.className = 'style-group-title';
    heading.textContent = section.title;
    group.append(heading);

    for (const ctrl of section.controls) {
      const row = document.createElement('div');
      row.className = 'style-control';

      const header = document.createElement('div');
      header.className = 'style-control-header';

      const label = document.createElement('label');
      label.htmlFor = `ctrl-${ctrl.id}`;
      label.textContent = ctrl.label;
      header.append(label);

      let readout = null;
      let input;

      if (ctrl.type === 'select') {
        input = document.createElement('select');
        input.id = `ctrl-${ctrl.id}`;
        input.className = 'style-select';
        for (const opt of ctrl.options) {
          const option = document.createElement('option');
          option.value = opt.value;
          option.textContent = opt.label;
          input.append(option);
        }
        const customOpt = document.createElement('option');
        customOpt.value = '__custom__';
        customOpt.textContent = 'Custom (CSS)';
        customOpt.hidden = true;
        input.append(customOpt);

        input.addEventListener('change', () => {
          if (input.value === '__custom__') return;
          customOpt.hidden = true;
          commit(ctrl.cssVar, input.value);
        });
      } else {
        readout = document.createElement('span');
        readout.className = 'style-value';
        readout.textContent = formatReadout(ctrl.fallback, ctrl.unit);
        header.append(readout);

        input = document.createElement('input');
        input.id = `ctrl-${ctrl.id}`;
        input.type = 'range';
        input.className = 'style-range';
        input.min = String(ctrl.min);
        input.max = String(ctrl.max);
        input.step = String(ctrl.step);
        input.value = String(ctrl.fallback);

        input.addEventListener('input', () => {
          const num = parseFloat(input.value);
          readout.textContent = formatReadout(num, ctrl.unit);
          commit(ctrl.cssVar, `${num}${ctrl.unit}`);
        });
      }

      row.append(header, input);
      group.append(row);
      bindings.set(ctrl.cssVar, { ctrl, input, readout });
    }

    container.append(group);
  }

  function collectValues() {
    const out = {};
    for (const [cssVar, { ctrl, input }] of bindings) {
      if (ctrl.type === 'select') {
        out[cssVar] = input.value === '__custom__' ? ctrl.fallback : input.value;
      } else {
        out[cssVar] = `${parseFloat(input.value)}${ctrl.unit}`;
      }
    }
    return out;
  }

  function commit(cssVar, rawValue) {
    const nextCss = applyVarToCss(getCss(), cssVar, rawValue, collectValues());
    onCssChange(nextCss);
  }

  function syncFromCss(css) {
    for (const [cssVar, { ctrl, input, readout }] of bindings) {
      const raw = readVarFromCss(css, cssVar);
      if (ctrl.type === 'select') {
        const customOpt = input.querySelector('option[value="__custom__"]');
        if (!raw) {
          customOpt.hidden = true;
          input.value = ctrl.fallback;
        } else {
          const norm = normalizeFont(raw);
          const match = ctrl.options.find((o) => normalizeFont(o.value) === norm);
          if (match) {
            customOpt.hidden = true;
            input.value = match.value;
          } else {
            customOpt.hidden = false;
            input.value = '__custom__';
          }
        }
      } else {
        const parsed = raw ? parseFloat(raw) : NaN;
        const val = Number.isFinite(parsed)
          ? Math.min(ctrl.max, Math.max(ctrl.min, parsed))
          : ctrl.fallback;
        input.value = String(val);
        readout.textContent = formatReadout(Number.isFinite(parsed) ? parsed : val, ctrl.unit);
      }
    }
  }

  function getSummary() {
    const bodySize = bindings.get('--body-size')?.readout.textContent ?? '11 pt';
    const marginY = parseFloat(bindings.get('--margin-y')?.input.value ?? '22');
    const marginX = parseFloat(bindings.get('--margin-x')?.input.value ?? '20');
    return `Body ${bodySize} · Margins ${marginY} × ${marginX} mm`;
  }

  return { syncFromCss, getSummary };
}
