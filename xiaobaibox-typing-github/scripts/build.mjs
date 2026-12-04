import { readFile, mkdir, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');
const output = new URL('dist/', root);
const entry = './src/main.js';
const modules = [
  'presets', 'state', 'text', 'materials', 'scoring',
  'pacing', 'speech', 'ui', 'events', 'main',
];

// Source modules use named imports and unique top-level bindings.
const scripts = await Promise.all(modules.map(async (name) => {
  const code = await read(`src/${name}.js`);
  return code.replace(/^import \{[^\n]+\} from '\.\/[\w-]+\.js';\n/gm, '')
    .replace(/^export (?=(?:function|const|let) )/gm, '')
    .trim();
}));
let html = await read('index.html');
const styles = [...html.matchAll(/<link rel="stylesheet" href="\.\/(src\/styles\/[^"]+)">/g)];
for (const [tag, file] of styles) {
  const css = await read(file);
  html = html.replace(tag, () => `<style>\n${css}</style>`);
}
const scriptTag = `<script type="module" src="${entry}"></script>`;
if (!html.includes(scriptTag) || styles.length === 0) {
  throw new Error('Source entry or styles not found');
}
const notices = (await read('LICENSE')) + '\n' + (await read('THIRD_PARTY_NOTICES'));
const bundle = scripts.join('\n\n').replace(/<\/script/gi, '<\\/script');
html = html.replace(scriptTag, () =>
  `<!--\n${notices}-->\n<script>\n(() => {\n"use strict";\n${bundle}\n})();\n</script>`);
await mkdir(output, { recursive: true });
await writeFile(new URL('index.html', output), html);
console.log('Built dist/index.html');
