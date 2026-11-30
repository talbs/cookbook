import { build } from 'esbuild';
import { bundleAsync } from 'lightningcss';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const COMPONENTS_FOLDER = 'node_modules/@awesome.me/webawesome/dist/components';
const STYLESHEET = 'node_modules/@awesome.me/webawesome/dist/styles/webawesome.css';
// timers.js makes its counters itself, so no built page names them.
const COMPONENTS_ONLY_SCRIPTS_MAKE = ['wa-counter'];

function collectComponentsInPages(pages) {
  const tagNames = new Set(COMPONENTS_ONLY_SCRIPTS_MAKE);
  for (const { content } of pages) {
    for (const [, tagName] of content.matchAll(/<(wa-[a-z-]+)/g)) {
      tagNames.add(tagName);
    }
  }
  return [...tagNames].sort();
}

function findComponentFile(tagName) {
  const name = tagName.replace(/^wa-/, '');
  const path = join(COMPONENTS_FOLDER, name, `${name}.js`);
  if (!existsSync(path)) throw new Error(`Web Awesome: no component for <${tagName}> at ${path}`);
  return path;
}

// The icon library comes first so no icon resolves against Web Awesome's own CDN library, and the loader comes last,
// where it finds every component already defined and only lifts wa-cloak.
export async function writeWebAwesomeBundle(pages, outputFolder) {
  const componentFiles = collectComponentsInPages(pages).map(findComponentFile);
  const entry = [
    "import './site/_webawesome/icon-library.js';",
    ...componentFiles.map(path => `import './${path}';`),
    "import '@awesome.me/webawesome/dist/webawesome.loader.js';",
    "export * from '@awesome.me/webawesome';",
  ].join('\n');
  await build({
    stdin: { contents: entry, resolveDir: '.', sourcefile: 'webawesome-entry.js' },
    bundle: true,
    format: 'esm',
    minify: true,
    external: ['/assets/*'],
    outfile: join(outputFolder, 'assets/webawesome.js'),
    logLevel: 'warning',
  });
}

// Web Awesome's stylesheets @import each other three levels deep, and a returning visitor waits on each level in turn.
export async function writeWebAwesomeStylesheet(outputFolder) {
  const { code } = await bundleAsync({ filename: STYLESHEET, minify: true });
  await writeFile(join(outputFolder, 'assets/webawesome.css'), code);
}
