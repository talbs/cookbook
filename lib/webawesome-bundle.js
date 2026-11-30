import { build } from 'esbuild';
import { bundleAsync } from 'lightningcss';
import { existsSync } from 'node:fs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const COMPONENTS_FOLDER = 'node_modules/@awesome.me/webawesome/dist/components';
const STYLESHEET = 'node_modules/@awesome.me/webawesome/dist/styles/webawesome.css';
const SITE_SCRIPTS_FOLDER = 'site/assets';
const NAMES_SITE_SCRIPTS_IMPORT = {
  registerCodeGrammar: '@awesome.me/webawesome/dist/components/code-highlighter/grammars.js',
};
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

// A name the bundle doesn't export would only fail in the visitor's browser, so catch it here.
async function checkSiteScriptImports() {
  for (const fileName of await readdir(SITE_SCRIPTS_FOLDER)) {
    if (!fileName.endsWith('.js')) continue;
    const source = await readFile(join(SITE_SCRIPTS_FOLDER, fileName), 'utf8');
    for (const [, importClause] of source.matchAll(/import\s+([^;]*?)\s+from\s+['"]webawesome['"]/g)) {
      if (!/^\{[^}]*\}$/.test(importClause)) {
        throw new Error(`Web Awesome: ${fileName} imports "${importClause}" from 'webawesome'. Only named imports are supported.`);
      }
      for (const importedName of importClause.slice(1, -1).split(',')) {
        const name = importedName.trim().split(/\s+as\s+/)[0];
        if (name && !Object.hasOwn(NAMES_SITE_SCRIPTS_IMPORT, name)) {
          throw new Error(`Web Awesome: ${fileName} imports "${name}" from 'webawesome'. Add it to NAMES_SITE_SCRIPTS_IMPORT in lib/webawesome-bundle.js.`);
        }
      }
    }
  }
}

// The icon library comes first so no icon resolves against Web Awesome's own CDN library, and the loader comes last,
// where it finds every component already defined and only lifts wa-cloak.
export async function writeWebAwesomeBundle(pages, outputFolder) {
  await checkSiteScriptImports();
  const componentFiles = collectComponentsInPages(pages).map(findComponentFile);
  const entry = [
    "import './site/_webawesome/icon-library.js';",
    ...componentFiles.map(path => `import './${path}';`),
    "import '@awesome.me/webawesome/dist/webawesome.loader.js';",
    ...Object.entries(NAMES_SITE_SCRIPTS_IMPORT).map(([name, path]) => `export { ${name} } from '${path}';`),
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
