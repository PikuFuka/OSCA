import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { __test, FORCE_LIGHT_SELECTORS } from './palette.js';

const { lightVars, darkVars } = __test;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(__dirname, '..');

const walk = (dir) => {
  let out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (['node_modules', 'dist', 'public'].includes(entry.name)) continue;
      out = out.concat(walk(full));
    } else if (/\.(tsx|ts|html)$/.test(entry.name) && !/\.test\./.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
};

const files = walk(frontendDir);
const classSet = new Set();
const tokenRe =
  /(?:(?:hover|focus|focus-within|focus-visible|active|disabled|group-hover|group-focus-within|peer-checked|peer-focus-visible|placeholder|selection|dark|sm|md|lg|xl|2xl):)*!?(?:bg|text|border-t|border-b|border-l|border-r|border|divide|ring-offset|ring|outline|shadow|from|via|to|placeholder|fill|stroke|caret|accent)-(?:canvas|surface-elevated|surface|line|fg|muted|primary-contrast|primary-hover|primary|success|warning|danger|focus|systemBlue|brand-primary|brand-navy|brand-accent|white|slate|gray|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)(?:-\d+)?(?:\/(?:\d+|\[[^\]]+\]))?(?![\w-])/g;

for (const file of files) {
  const txt = fs.readFileSync(file, 'utf8');
  let m;
  while ((m = tokenRe.exec(txt)) !== null) {
    classSet.add(m[0]);
  }
}

const cssEscape = (cls) => cls.replace(/([^a-zA-Z0-9_-])/g, '\\$1');

const EXCLUDE_LIGHT =
  ':not(:where(' +
  FORCE_LIGHT_SELECTORS.flatMap((s) => [s, `${s} *`]).join(', ') +
  '))';

const PROP_MAP = {
  bg: { role: 'bg', prop: 'background-color', alphaVar: '--tw-bg-opacity' },
  text: { role: 'fg', prop: 'color', alphaVar: '--tw-text-opacity' },
  placeholder: { role: 'fg', prop: 'color', alphaVar: null, pseudo: '::placeholder' },
  border: { role: 'line', prop: 'border-color', alphaVar: '--tw-border-opacity' },
  'border-t': { role: 'line', prop: 'border-top-color', alphaVar: '--tw-border-opacity' },
  'border-b': { role: 'line', prop: 'border-bottom-color', alphaVar: '--tw-border-opacity' },
  'border-l': { role: 'line', prop: 'border-left-color', alphaVar: '--tw-border-opacity' },
  'border-r': { role: 'line', prop: 'border-right-color', alphaVar: '--tw-border-opacity' },
  divide: {
    role: 'line',
    prop: 'border-color',
    alphaVar: '--tw-divide-opacity',
    child: ' > :not([hidden]) ~ :not([hidden])',
  },
  ring: { role: 'line', prop: '--tw-ring-color', alphaVar: '--tw-ring-opacity' },
  'ring-offset': { role: 'bg', prop: '--tw-ring-offset-color', alphaVar: null },
  outline: { role: 'line', prop: 'outline-color', alphaVar: null },
  shadow: { role: 'bg', prop: '--tw-shadow-color', alphaVar: null, isShadow: true },
  fill: { role: 'fg', prop: 'fill', alphaVar: null },
  stroke: { role: 'fg', prop: 'stroke', alphaVar: null },
  from: { role: 'bg', prop: '--tw-gradient-from', alphaVar: null, isGradFrom: true },
  via: { role: 'bg', prop: '--tw-gradient-via', alphaVar: null, isGradVia: true },
  to: { role: 'bg', prop: '--tw-gradient-to', alphaVar: null },
};

const SEMANTIC_VAR = {
  canvas: () => '--bg',
  surface: () => '--surface',
  'surface-elevated': () => '--surface-elevated',
  line: () => '--border',
  fg: () => '--text',
  muted: () => '--text-muted',
  'primary-contrast': () => '--primary-contrast',
  success: () => '--success',
  warning: () => '--warning',
  danger: () => '--danger',
  focus: () => '--ring',
  primary: (role) => `--c-primary-${role}`,
  'primary-hover': (role) => `--c-primary-hover-${role}`,
  systemBlue: (role) => `--c-systemBlue-${role}`,
  'brand-primary': (role) => `--c-systemBlue-${role}`,
  'brand-navy': (role) => `--c-brand-navy-${role}`,
  'brand-accent': (role) => `--c-brand-accent-${role}`,
};

const resolveColorVar = (colorPart, role) => {
  if (SEMANTIC_VAR[colorPart]) return SEMANTIC_VAR[colorPart](role);
  if (colorPart === 'white') {
    if (role === 'fg') return null; // text-white stays true white
    return `--c-white-${role}`;
  }
  const m = colorPart.match(
    /^(slate|gray|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-(\d+)$/
  );
  if (!m) return null;
  const pal = m[1] === 'gray' ? 'slate' : m[1];
  const shade = m[2];
  const v = `--c-${pal}-${shade}-${role}`;
  return darkVars[v] ? v : null;
};

const parseAlpha = (alphaStr) => {
  if (!alphaStr) return null;
  if (alphaStr.startsWith('[') && alphaStr.endsWith(']')) {
    return alphaStr.slice(1, -1);
  }
  const num = Number(alphaStr);
  return Number.isFinite(num) ? String(num / 100) : null;
};

/**
 * Resolve dark-mode `--tw-shadow-color` so light-mode colored shadows
 * (e.g. `shadow-slate-200`, `shadow-blue-100`, `shadow-emerald-100`) cast
 * grounded dark shadows instead of bright light underglows on `#0F1115`.
 */
const resolveDarkShadowColor = (colorPart, alphaStr, varName) => {
  const alphaNum = alphaStr ? Number(alphaStr) : null;
  const hasNumericAlpha = alphaNum !== null && Number.isFinite(alphaNum);
  const clamp = (v, min, max) => Number(Math.min(max, Math.max(min, v)).toFixed(2));

  const neutralSemantic = new Set([
    'white',
    'canvas',
    'surface',
    'surface-elevated',
    'line',
    'fg',
    'muted',
    'primary-contrast',
  ]);
  const palMatch = colorPart.match(
    /^(slate|gray|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-(\d+)$/
  );

  // Neutral / light-pastel (50-300) / deep-shade (800-950) shadows -> pure black shadow.
  if (neutralSemantic.has(colorPart)) {
    const a = hasNumericAlpha ? clamp(alphaNum * 0.7, 0.3, 0.5) : 0.42;
    return `rgb(0 0 0 / ${a})`;
  }
  if (palMatch) {
    const pal = palMatch[1] === 'gray' ? 'slate' : palMatch[1];
    const shade = Number(palMatch[2]);
    if (pal === 'slate') {
      const a = !hasNumericAlpha
        ? 0.42
        : shade >= 700
        ? clamp(alphaNum * 2.5, 0.42, 0.6)
        : clamp(alphaNum * 0.7, 0.3, 0.48);
      return `rgb(0 0 0 / ${a})`;
    }
    if (shade <= 300) {
      const a = hasNumericAlpha ? clamp(alphaNum * 0.7, 0.28, 0.45) : 0.42;
      return `rgb(0 0 0 / ${a})`;
    }
    if (shade >= 800) {
      const a = hasNumericAlpha ? clamp(alphaNum * 2.5, 0.42, 0.6) : 0.48;
      return `rgb(0 0 0 / ${a})`;
    }
  }

  // Mid-range saturated accent shadows (400-700, primary, systemBlue, etc.) -> subtle desaturated tint.
  const a = hasNumericAlpha ? clamp(alphaNum, 0.08, 0.25) : 0.22;
  return `rgb(var(${varName}) / ${a})`;
};

const BP = {
  sm: '(min-width: 640px)',
  md: '(min-width: 768px)',
  lg: '(min-width: 1024px)',
  xl: '(min-width: 1280px)',
  '2xl': '(min-width: 1536px)',
};

const semanticRules = [];
const darkRules = [];

const sorted = [...classSet].sort((a, b) => {
  const ca = (a.match(/:/g) || []).length;
  const cb = (b.match(/:/g) || []).length;
  return ca - cb || a.localeCompare(b);
});

for (const rawCls of sorted) {
  const parts = rawCls.split(':');
  const utilRaw = parts.pop();
  const variants = parts;
  const important = utilRaw.startsWith('!');
  const util = important ? utilRaw.slice(1) : utilRaw;

  const m = util.match(
    /^(bg|text|placeholder|border-t|border-b|border-l|border-r|border|divide|ring-offset|ring|outline|shadow|fill|stroke|from|via|to)-([a-zA-Z0-9-]+?)(?:\/(\d+|\[[^\]]+\]))?$/
  );
  if (!m) continue;
  const [, prefix, colorPart, alphaRaw] = m;
  const meta = PROP_MAP[prefix];
  if (!meta) continue;

  const isSemanticToken = Object.prototype.hasOwnProperty.call(SEMANTIC_VAR, colorPart);
  const isDarkVariant = variants.includes('dark');
  const varName = resolveColorVar(colorPart, meta.role);
  if (!varName) continue;

  const alpha = parseAlpha(alphaRaw);
  const colorExpr = alpha
    ? `rgb(var(${varName}) / ${alpha})`
    : meta.alphaVar
    ? `rgb(var(${varName}) / var(${meta.alphaVar}, 1))`
    : `rgb(var(${varName}))`;

  let decl = '';
  if (meta.isShadow) {
    const shadowColor = resolveDarkShadowColor(colorPart, alpha, varName);
    const imp = important ? ' !important' : '';
    decl = isDarkVariant
      ? `--tw-shadow-color: ${shadowColor}${imp}; --tw-shadow: var(--tw-shadow-colored)${imp};`
      : `--tw-shadow-color: ${shadowColor}${imp};`;
  } else if (meta.isGradFrom) {
    decl = `--tw-gradient-from: ${colorExpr} var(--tw-gradient-from-position); --tw-gradient-to: rgb(var(${varName}) / 0) var(--tw-gradient-to-position); --tw-gradient-stops: var(--tw-gradient-from), var(--tw-gradient-to);`;
  } else if (meta.isGradVia) {
    decl = `--tw-gradient-to: rgb(var(${varName}) / 0) var(--tw-gradient-to-position); --tw-gradient-stops: var(--tw-gradient-from), ${colorExpr} var(--tw-gradient-via-position), var(--tw-gradient-to);`;
  } else {
    decl = `${meta.prop}: ${colorExpr}${important ? ' !important' : ''};`;
  }

  let media = null;
  let pre = '';
  let post = '';
  let pseudo = meta.pseudo || '';
  let isSelection = false;
  let unsupported = false;
  for (const v of variants) {
    if (v === 'dark') continue;
    else if (BP[v]) media = BP[v];
    else if (v === 'hover') post += ':hover';
    else if (v === 'focus') post += ':focus';
    else if (v === 'focus-within') post += ':focus-within';
    else if (v === 'focus-visible') post += ':focus-visible';
    else if (v === 'active') post += ':active';
    else if (v === 'disabled') post += ':disabled';
    else if (v === 'group-hover') pre += '.group:hover ';
    else if (v === 'group-focus-within') pre += '.group:focus-within ';
    else if (v === 'peer-checked') pre += '.peer:checked ~ ';
    else if (v === 'peer-focus-visible') pre += '.peer:focus-visible ~ ';
    else if (v === 'placeholder') pseudo = '::placeholder';
    else if (v === 'selection') isSelection = true;
    else unsupported = true;
  }
  if (unsupported) continue;

  const esc = `.${cssEscape(rawCls)}`;

  const buildRule = (prefixSel, excludeLight) => {
    const base = `${prefixSel} ${pre}${esc}${post}${excludeLight ? EXCLUDE_LIGHT : ''}`;
    if (isSelection) {
      const sel = `${base}::selection, ${base} *::selection`;
      return `${sel} { ${decl} }`;
    }
    const sel = `${base}${pseudo}${meta.child || ''}`;
    return `${sel} { ${decl} }`;
  };

  if (isDarkVariant || meta.isShadow) {
    const rule = buildRule(':root[data-theme="dark"]', true);
    darkRules.push(media ? `@media ${media} { ${rule} }` : rule);
  } else if (isSemanticToken) {
    const rule = buildRule('html', false);
    semanticRules.push(media ? `@media ${media} { ${rule} }` : rule);
  } else {
    // Uses var(--c-*), so .force-light / print scopes automatically resolve to lightVars.
    const rule = buildRule(':root[data-theme="dark"]', false);
    darkRules.push(media ? `@media ${media} { ${rule} }` : rule);
  }
}

const fmtVars = (obj) =>
  Object.entries(obj)
    .map(([k, v]) => `  ${k}: ${v};`)
    .join('\n');

const out = [
  '/* ==========================================================================',
  ' * Self-sufficient theme tokens & dark-mode screen stylesheet.',
  ' * Generated from theme/palette.js so both live Vite HMR (even without a dev',
  ' * server restart) and production builds render identical light/dark themes.',
  ' * Printing and .force-light scopes always preserve the light palette.',
  ' * ========================================================================== */',
  '',
  `${[':root', ...FORCE_LIGHT_SELECTORS].join(',\n')} {`,
  fmtVars(lightVars),
  '}',
  '',
  '@media screen {',
  '  :root[data-theme="dark"] {',
  fmtVars(darkVars),
  '  }',
  '}',
  '',
  '/* Semantic utility classes (active in both light & dark via CSS variables) */',
  ...semanticRules,
  '',
  '/* Dark-mode screen overrides for Tailwind color utilities */',
  '@media screen {',
  ...darkRules.map((r) => `  ${r}`),
  '',
  '  /* Clean dark elevation on Login card & ambient stage highlight */',
  '  :root[data-theme="dark"] .login-card {',
  '    box-shadow: 0 16px 40px -16px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(255, 255, 255, 0.05);',
  '  }',
  '}',
  '',
].join('\n');

const outPath = path.join(__dirname, 'dark.css');
fs.writeFileSync(outPath, out, 'utf8');
console.log(
  `Generated ${path.relative(process.cwd(), outPath)}: ${semanticRules.length} semantic rules, ${darkRules.length} dark rules, ${out.length} bytes`
);
