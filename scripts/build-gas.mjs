import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const distDir = path.join(root, 'dist');
const appsDir = path.join(root, 'apps-script');
const indexSource = path.join(distDir, 'index.html');
const faviconPath = path.join(root, 'public', 'favicon.svg');

const CHARS_PER_PART = 60_000;
const MAX_PART_BYTES = 150 * 1024;

if (!fs.existsSync(indexSource)) {
  throw new Error('dist/index.html não encontrado. Rode "npm run build" antes.');
}

const distHtml = fs.readFileSync(indexSource, 'utf8');
const headMatch = distHtml.match(/<head>([\s\S]*?)<\/head>/i);
if (!headMatch) throw new Error('Não foi possível encontrar o <head> do build.');

let head = headMatch[1];

const stylesheetHrefs = [...head.matchAll(/<link\b[^>]*\brel="stylesheet"[^>]*>/gi)]
  .map((match) => match[0].match(/href="([^"]+)"/)?.[1])
  .filter(Boolean);
const scriptSrcs = [...distHtml.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>/gi)].map(
  (match) => match[1],
);

if (stylesheetHrefs.length === 0 || scriptSrcs.length === 0) {
  throw new Error('O build precisa gerar CSS e JS separados para o Apps Script.');
}

const readDistAsset = (url) => {
  const relative = url.replace(/^\.?\//, '');
  const filePath = path.join(distDir, relative);
  if (!fs.existsSync(filePath)) throw new Error(`Asset não encontrado: ${url}`);
  return fs.readFileSync(filePath, 'utf8');
};

let css = stylesheetHrefs.map(readDistAsset).join('\n');
const js = scriptSrcs.map(readDistAsset).join('\n');

// O HtmlService não deve depender do CDN da IBM: as fontes Latin do
// @fontsource já estão embutidas como data URI no CSS.
css = css.replace(/@font-face\s*\{[^{}]*\}/gi, (block) =>
  block.includes('s81c.com') ? '' : block,
);

// Mantém apenas WOFF2: o fallback WOFF duplicava o tamanho de cada partial.
css = css.replace(/,\s*url\(data:font\/woff;base64,[^)]+\)\s*format\((["'])woff\1\)/gi, '');

if (/<\/style>/i.test(css)) throw new Error('O CSS contém uma tag </style> inesperada.');
if (js.includes('import.meta') || js.includes('export{') || /export\s+default\s/.test(js)) {
  throw new Error('O bundle usa recursos de módulo incompatíveis com a injeção clássica.');
}

head = head
  .replace(/<link\b[^>]*\brel="stylesheet"[^>]*>\s*/gi, '')
  .replace(/<link\b[^>]*\brel="icon"[^>]*>\s*/gi, '')
  .replace(/<script\b[^>]*src="[^"]+"[^>]*><\/script>\s*/gi, '');

if (fs.existsSync(faviconPath)) {
  const dataUri = `data:image/svg+xml;base64,${fs.readFileSync(faviconPath).toString('base64')}`;
  head += `\n    <link rel="icon" href="${dataUri}" />`;
}

/**
 * Divide CSS em pontos seguros (fora de regras, strings e comentários).
 */
function splitCss(source) {
  const chunks = [];
  let start = 0;

  while (start < source.length) {
    let depth = 0;
    let quote = null;
    let comment = false;
    let boundary = -1;
    let index = start;

    for (; index < source.length; index += 1) {
      const char = source[index];
      const next = source[index + 1];

      if (comment) {
        if (char === '*' && next === '/') {
          comment = false;
          index += 1;
        }
        continue;
      }
      if (quote) {
        if (char === '\\') index += 1;
        else if (char === quote) quote = null;
        continue;
      }
      if (char === '/' && next === '*') {
        comment = true;
        index += 1;
        continue;
      }
      if (char === '"' || char === "'") {
        quote = char;
        continue;
      }
      if (char === '{') depth += 1;
      if (char === '}') {
        depth -= 1;
        if (depth === 0) {
          boundary = index + 1;
          if (boundary - start >= CHARS_PER_PART) break;
        }
      }
    }

    if (boundary <= start) {
      boundary = Math.min(start + CHARS_PER_PART, source.length);
    }
    chunks.push(source.slice(start, boundary));
    start = boundary;
  }

  return chunks;
}

function splitText(source) {
  const chunks = [];
  for (let start = 0; start < source.length; start += CHARS_PER_PART) {
    chunks.push(source.slice(start, start + CHARS_PER_PART));
  }
  return chunks;
}

const pad = (value, size = 3) => String(value).padStart(size, '0');
const generatedPattern = /^(Index|AflStyles\d+|AflScripts\d+)\.html$/;

fs.mkdirSync(appsDir, { recursive: true });
for (const file of fs.readdirSync(appsDir)) {
  if (generatedPattern.test(file)) fs.rmSync(path.join(appsDir, file));
}

const cssChunks = splitCss(css).filter((chunk) => chunk.trim().length > 0);
const jsChunks = splitText(js).filter((chunk) => chunk.trim().length > 0);
const files = [];

cssChunks.forEach((chunk, index) => {
  const name = `AflStyles${pad(index + 1)}`;
  const content = `<style>${chunk}</style>`;
  files.push({ name, content, kind: 'CSS' });
});

jsChunks.forEach((chunk, index) => {
  const name = `AflScripts${pad(index + 1)}`;
  const payload = JSON.stringify(chunk)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  const content =
    `<script>window.__AFL_PARTS__=window.__AFL_PARTS__||[];` +
    `window.__AFL_PARTS__.push(${payload});</script>`;
  files.push({ name, content, kind: 'JS' });
});

for (const file of files) {
  const filePath = path.join(appsDir, `${file.name}.html`);
  fs.writeFileSync(filePath, file.content, 'utf8');
  const size = Buffer.byteLength(file.content, 'utf8');
  if (size > MAX_PART_BYTES) {
    throw new Error(`${file.name}.html tem ${Math.round(size / 1024)} KB; reduza CHARS_PER_PART.`);
  }
}

const styleIncludes = files
  .filter((file) => file.kind === 'CSS')
  .map((file) => `    <?!= include('${file.name}') ?>`)
  .join('\n');

const scriptIncludes = files
  .filter((file) => file.kind === 'JS')
  .map((file) => `    <?!= include('${file.name}') ?>`)
  .join('\n');

const html = `<!doctype html>
<html lang="pt-BR">
  <head>
${head}
${styleIncludes}
  </head>
  <body>
    <script>
      window.__AFL_BOOT__ = <?!= bootJson ?>;
    </script>
    <div id="root">
      <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f4f4f4;color:#525252;font-family:system-ui,sans-serif;font-size:14px">
        Carregando AFL Relatórios Fotográficos…
      </div>
    </div>
${scriptIncludes}
    <script>
      (function () {
        var code = '"use strict";\\n' + (window.__AFL_PARTS__ || []).join('');
        var script = document.createElement('script');
        script.textContent = code;
        document.body.appendChild(script);
      })();
    </script>
  </body>
</html>
`;

fs.writeFileSync(path.join(appsDir, 'Index.html'), html, 'utf8');

const totalBytes = files.reduce(
  (sum, file) => sum + Buffer.byteLength(file.content, 'utf8'),
  0,
);
const largest = files.reduce(
  (max, file) => Math.max(max, Buffer.byteLength(file.content, 'utf8')),
  0,
);
console.log(
  `Apps Script gerado: Index.html + ${cssChunks.length} CSS + ${jsChunks.length} JS ` +
    `(${(totalBytes / 1024 / 1024).toFixed(2)} MB, maior partial ${Math.round(largest / 1024)} KB).`,
);
