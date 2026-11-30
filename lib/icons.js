import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { getIconFolder } from '@awesome.me/webawesome/dist/components/icon/library.default.js';
import { ICON_NAMES } from './icon-names.js';

// The Font Awesome release Web Awesome 3.15 asks for.
const ICON_RELEASE = '7.3.0';
const CACHE_FOLDER = join('.cache/icons', ICON_RELEASE);
const API_URL = 'https://api.fontawesome.com';
const ICON_NAME_PATTERN = /^[a-z0-9-]+$/;

// Search results get their icon from search.js, and these two are only ever set by a script, so no built page names them.
const ICONS_ONLY_SCRIPTS_ASK_FOR = [
  ...ICON_NAMES.map(name => ({ folder: 'duotone-light', name })),
  { folder: 'regular', name: 'stop' },
  { folder: 'regular', name: 'bread-slice' },
];

function readAttribute(tag, attribute) {
  return tag.match(new RegExp(`\\s${attribute}="([^"]*)"`))?.[1];
}

export async function listHtmlFiles(folder) {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });
  return entries.filter(entry => entry.isFile() && entry.name.endsWith('.html')).map(entry => join(entry.parentPath, entry.name));
}

async function collectIconsInPages(outputFolder) {
  const icons = [];
  for (const path of await listHtmlFiles(outputFolder)) {
    const html = await readFile(path, 'utf8');
    for (const [tag] of html.matchAll(/<wa-icon\b[^>]*>/g)) {
      const name = readAttribute(tag, 'name');
      if (!name) continue;
      const family = readAttribute(tag, 'family') ?? 'classic';
      const variant = readAttribute(tag, 'variant') ?? 'solid';
      icons.push({ folder: getIconFolder(name, family, variant), name });
    }
  }
  return icons;
}

function keyOf(icon) {
  return `${icon.folder}/${icon.name}`;
}

function listDistinct(icons) {
  const iconsByKey = new Map(icons.map(icon => [keyOf(icon), icon]));
  return [...iconsByKey.values()].sort((first, second) => keyOf(first).localeCompare(keyOf(second)));
}

// A folder name is how Web Awesome spells a family and style; the API spells them as two words in capitals.
function describeFamilyStyle(folder) {
  const [family, style] = folder.startsWith('duotone') ? ['DUOTONE', folder.split('-')[1] ?? 'solid'] : ['CLASSIC', folder];
  if (!['thin', 'light', 'regular', 'solid'].includes(style)) {
    throw new Error(`Icons: the build doesn't know how to ask the API for the "${folder}" style`);
  }
  return `{ family: ${family}, style: ${style.toUpperCase()} }`;
}

async function requestAccessToken(apiToken) {
  const response = await fetch(`${API_URL}/token`, { method: 'POST', headers: { Authorization: `Bearer ${apiToken}` } });
  if (!response.ok) throw new Error(`Icons: Font Awesome turned down the API token (${response.status})`);
  const { access_token: accessToken } = await response.json();
  return accessToken;
}

async function fetchIcons(icons, apiToken) {
  const fields = icons.map((icon, index) => {
    if (!ICON_NAME_PATTERN.test(icon.name)) throw new Error(`Icons: "${icon.name}" isn't an icon name`);
    return `i${index}: icon(name: "${icon.name}") { svgs(filter: { familyStyles: [${describeFamilyStyle(icon.folder)}] }) { html } }`;
  });
  const query = `{ release(version: "${ICON_RELEASE}") { ${fields.join(' ')} } }`;
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await requestAccessToken(apiToken)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  if (!response.ok) throw new Error(`Icons: the Font Awesome API answered ${response.status}`);
  const { data, errors } = await response.json();
  if (errors?.length) throw new Error(`Icons: the Font Awesome API said ${errors.map(error => error.message).join('; ')}`);
  return icons.map((icon, index) => data.release[`i${index}`]?.svgs?.[0]?.html);
}

function cachePathOf(icon) {
  return join(CACHE_FOLDER, icon.folder, `${icon.name}.svg`);
}

export async function loadIcons(icons) {
  const distinctIcons = listDistinct(icons);
  const uncachedIcons = distinctIcons.filter(icon => !existsSync(cachePathOf(icon)));
  if (uncachedIcons.length > 0) {
    const apiToken = process.env.FONTAWESOME_API_TOKEN;
    const uncachedKeys = uncachedIcons.map(keyOf).join(', ');
    if (!apiToken) throw new Error(`Icons: FONTAWESOME_API_TOKEN isn't set, and these aren't cached: ${uncachedKeys}`);
    const svgs = await fetchIcons(uncachedIcons, apiToken);
    const missingKeys = uncachedIcons.filter((icon, index) => !svgs[index]).map(keyOf);
    if (missingKeys.length > 0) throw new Error(`Icons: Font Awesome has no ${missingKeys.join(', ')}`);
    for (const [index, icon] of uncachedIcons.entries()) {
      await mkdir(dirname(cachePathOf(icon)), { recursive: true });
      await writeFile(cachePathOf(icon), svgs[index]);
    }
  }
  const svgsByKey = new Map();
  for (const icon of distinctIcons) {
    svgsByKey.set(keyOf(icon), await readFile(cachePathOf(icon), 'utf8'));
  }
  return svgsByKey;
}

// Does ahead of time what Web Awesome's own icon library does to each icon once it arrives.
function prepareSvg(svg) {
  let prepared = svg.replace(/<!--[\s\S]*?-->/g, '');
  if (!/^<svg[^>]*\sfill=/.test(prepared)) prepared = prepared.replace('<svg', '<svg fill="currentColor"');
  const isDuotone = /<path[^>]*\sopacity=/.test(prepared) && /<path(?![^>]*\sopacity=)/.test(prepared);
  if (!isDuotone) return prepared;
  return prepared.replace(/<path\b([^>]*)>/g, (pathTag, attributes) => {
    const role = /\sopacity=/.test(attributes) ? 'secondary' : 'primary';
    return `<path data-duotone-${role}=""${attributes}>`;
  });
}

export async function writeIconBundle(outputFolder) {
  const icons = [...(await collectIconsInPages(outputFolder)), ...ICONS_ONLY_SCRIPTS_ASK_FOR];
  const svgsByKey = await loadIcons(icons);
  const svgsForPage = {};
  for (const [key, svg] of svgsByKey) {
    svgsForPage[key] = prepareSvg(svg);
  }
  await mkdir(join(outputFolder, 'assets'), { recursive: true });
  await writeFile(join(outputFolder, 'assets/icons.js'), `export default ${JSON.stringify(svgsForPage)};\n`);
}
