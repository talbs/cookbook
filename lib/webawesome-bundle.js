import { build } from 'esbuild';
import { bundleAsync } from 'lightningcss';
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { listHtmlFiles } from './icons.js';

const COMPONENTS_FOLDER = 'node_modules/@awesome.me/webawesome/dist/components';
const STYLES_FOLDER = 'node_modules/@awesome.me/webawesome/dist-cdn/styles';
const STYLESHEETS = ['themes/default.css', 'utilities.css', 'native.css'];
// timers.js makes its counters itself, so no built page names them.
const COMPONENTS_ONLY_SCRIPTS_MAKE = ['wa-counter'];

async function collectComponentsInPages(outputFolder) {
  const tagNames = new Set(COMPONENTS_ONLY_SCRIPTS_MAKE);
  for (const path of await listHtmlFiles(outputFolder)) {
    const html = await readFile(path, 'utf8');
    for (const [, tagName] of html.matchAll(/<(wa-[a-z-]+)/g)) {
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

// One file instead of the loader fetching each component and its chunks, a round trip per level of imports.
// The icon library comes first so no icon resolves against Web Awesome's own CDN library, and the loader comes last,
// where it finds every component already defined and only lifts wa-cloak.
export async function writeWebAwesomeBundle(outputFolder) {
  const componentFiles = (await collectComponentsInPages(outputFolder)).map(findComponentFile);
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
  const entryPath = join(STYLES_FOLDER, 'webawesome.css');
  const entry = STYLESHEETS.map(path => `@import '${path}';`).join('\n');
  const { code } = await bundleAsync({
    filename: entryPath,
    minify: true,
    resolver: { read: path => (path.endsWith(entryPath) ? entry : readFile(path, 'utf8')) },
  });
  await writeFile(join(outputFolder, 'assets/webawesome.css'), code);
}
