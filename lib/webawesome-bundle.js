import { build } from 'esbuild';
import { bundleAsync } from 'lightningcss';
import { existsSync } from 'node:fs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { hashAssetVersion } from './asset-version.js';
import { readAttribute } from './icons.js';

const COMPONENTS_FOLDER = 'node_modules/@awesome.me/webawesome/dist/components';
const STYLESHEET = 'node_modules/@awesome.me/webawesome/dist/styles/webawesome.css';
const SITE_SCRIPTS_FOLDER = 'site/assets';
const NAMES_SITE_SCRIPTS_IMPORT = {
  registerCodeGrammar: '@awesome.me/webawesome/dist/components/code-highlighter/grammars.js',
};
// timers.js makes its counters itself, so no built page names them.
const COMPONENTS_ONLY_SCRIPTS_MAKE = ['wa-counter'];
const SYSTEM_ICONS_MARKER = '// src/components/icon/library.system.ts';
const SYSTEM_ICONS_TO_KEEP = {
  // The checkbox picks check or minus, and details picks chevron-left or chevron-right, in code, so the name check
  // below never sees them.
  solid: ['bars', 'check', 'minus', 'chevron-down', 'chevron-left', 'chevron-right', 'xmark'],
  // circle-question is what the system library shows for a name it doesn't have.
  regular: ['copy', 'circle-xmark', 'eye', 'eye-slash', 'circle-question'],
};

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

function removeUnusedSystemIcons(source) {
  const keptLines = [];
  const namesFound = new Set();
  let variant = null;
  for (const line of source.split('\n')) {
    const variantMatch = line.match(/^\s*(solid|regular): \{$/);
    if (variantMatch) variant = variantMatch[1];
    else if (/^\s*\},?$/.test(line)) variant = null;
    const iconName = variant && line.match(/^\s*"?([a-z-]+)"?: `/)?.[1];
    if (iconName) {
      if (!SYSTEM_ICONS_TO_KEEP[variant].includes(iconName)) continue;
      namesFound.add(`${variant}/${iconName}`);
    }
    keptLines.push(line);
  }
  for (const [variant, names] of Object.entries(SYSTEM_ICONS_TO_KEEP)) {
    for (const name of names) {
      if (!namesFound.has(`${variant}/${name}`)) {
        throw new Error(`Web Awesome: no ${variant} system icon "${name}". Remove it from SYSTEM_ICONS_TO_KEEP in lib/webawesome-bundle.js.`);
      }
    }
  }
  return keptLines.join('\n');
}

function collectSystemIcons(source, systemIcons) {
  for (const [tag] of source.matchAll(/<wa-icon\b[^>]*>/g)) {
    if (readAttribute(tag, 'library') !== 'system') continue;
    const name = readAttribute(tag, 'name');
    if (!name || name.includes('${')) continue;
    systemIcons.push({ name, variant: readAttribute(tag, 'variant') ?? 'solid' });
  }
}

// The system library falls back from any variant to regular, but never from regular to solid.
function isSystemIconKept({ name, variant }) {
  if (SYSTEM_ICONS_TO_KEEP.regular.includes(name)) return true;
  return variant !== 'regular' && SYSTEM_ICONS_TO_KEEP.solid.includes(name);
}

// Web Awesome ships about 100 icons for its own components to use, and the page waits on all of them.
function keepOnlyUsedSystemIcons() {
  return {
    name: 'keep-only-used-system-icons',
    setup(build) {
      let hasFoundSystemIcons = false;
      const systemIconsInComponents = [];
      build.onLoad({ filter: /@awesome\.me[\\/]webawesome[\\/]dist[\\/].*\.js$/ }, async ({ path }) => {
        let contents = await readFile(path, 'utf8');
        collectSystemIcons(contents, systemIconsInComponents);
        if (contents.includes(SYSTEM_ICONS_MARKER)) {
          hasFoundSystemIcons = true;
          contents = removeUnusedSystemIcons(contents);
        }
        return { contents, loader: 'js' };
      });
      build.onEnd(() => {
        if (!hasFoundSystemIcons) {
          throw new Error(`Web Awesome: no module contains "${SYSTEM_ICONS_MARKER}". Update SYSTEM_ICONS_MARKER in lib/webawesome-bundle.js.`);
        }
        for (const icon of systemIconsInComponents) {
          if (!isSystemIconKept(icon)) {
            throw new Error(`Web Awesome: a component uses the ${icon.variant} system icon "${icon.name}". Add it to SYSTEM_ICONS_TO_KEEP in lib/webawesome-bundle.js.`);
          }
        }
      });
    },
  };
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
  const bundlePath = join(outputFolder, 'assets/webawesome.js');
  await build({
    stdin: { contents: entry, resolveDir: '.', sourcefile: 'webawesome-entry.js' },
    bundle: true,
    format: 'esm',
    minify: true,
    external: ['/assets/*'],
    outfile: bundlePath,
    logLevel: 'warning',
    plugins: [keepOnlyUsedSystemIcons()],
  });
  return hashAssetVersion(await readFile(bundlePath));
}

// Web Awesome's stylesheets @import each other three levels deep, and a returning visitor waits on each level in turn.
export async function writeWebAwesomeStylesheet(outputFolder) {
  const { code } = await bundleAsync({ filename: STYLESHEET, minify: true });
  await writeFile(join(outputFolder, 'assets/webawesome.css'), code);
}
