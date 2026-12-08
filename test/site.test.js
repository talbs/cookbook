import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Eleventy from '@11ty/eleventy';
import { hashAssetVersion, stampAssetVersions } from '../lib/asset-version.js';
import { loadRecipe } from '../lib/recipe.js';

let builtPages = [];

before(async () => {
  const eleventy = new Eleventy('.', '_site', { quietMode: true });
  builtPages = await eleventy.toJSON();
});

function listRecipePages() {
  return builtPages.filter(page => page.url.startsWith('/recipes/') && page.url.endsWith('/'));
}

function listHtmlPages() {
  return builtPages.filter(page => page.outputPath.endsWith('.html'));
}

function readJsonLd(page) {
  const match = page.content.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(match, `${page.url} has no JSON-LD script`);
  return JSON.parse(match[1]);
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== '';
}

test('every recipe file becomes a page at /recipes/<file name>/', () => {
  const recipeNames = readdirSync('recipes')
    .filter(fileName => fileName.endsWith('.cook'))
    .map(fileName => fileName.replace(/\.cook$/, ''));
  assert.ok(recipeNames.length > 0);

  const builtUrls = builtPages.map(page => page.url);
  for (const recipeName of recipeNames) {
    assert.ok(builtUrls.includes(`/recipes/${recipeName}/`), `no page at /recipes/${recipeName}/`);
  }
  assert.equal(listRecipePages().length, recipeNames.length);
});

test('the home page links to every recipe page', () => {
  const homePage = builtPages.find(page => page.url === '/');
  for (const page of listRecipePages()) {
    assert.ok(homePage.content.includes(`href="${page.url}"`), `the home page has no link to ${page.url}`);
  }
});

function listRecipeLinks(page) {
  const recipeUrls = new Set();
  for (const match of page.content.matchAll(/href="(\/recipes\/[^/"]+\/)"/g)) recipeUrls.add(match[1]);
  return [...recipeUrls].sort();
}

test('About links each source to its page once it has two recipes, and to its only recipe before that', () => {
  const recipeUrlsBySource = new Map();
  for (const page of listRecipePages()) {
    const sourceName = loadRecipe(page.inputPath).source?.name;
    if (!sourceName) continue;
    if (!recipeUrlsBySource.has(sourceName)) recipeUrlsBySource.set(sourceName, []);
    recipeUrlsBySource.get(sourceName).push(page.url);
  }
  const aboutPage = builtPages.find(page => page.url === '/about/');
  const sourcePages = builtPages.filter(page => page.url.startsWith('/sources/'));
  const sourcePageUrlsByRecipeList = new Map(sourcePages.map(page => [listRecipeLinks(page).join(), page.url]));

  let multiRecipeSourceCount = 0;
  for (const [sourceName, recipeUrls] of recipeUrlsBySource) {
    if (recipeUrls.length === 1) {
      assert.ok(aboutPage.content.includes(`href="${recipeUrls[0]}"`), `About has no link from ${sourceName} to ${recipeUrls[0]}`);
      continue;
    }
    multiRecipeSourceCount += 1;
    const sourcePageUrl = sourcePageUrlsByRecipeList.get(recipeUrls.toSorted().join());
    assert.ok(sourcePageUrl, `no source page lists exactly the ${recipeUrls.length} recipes from ${sourceName}`);
    assert.ok(aboutPage.content.includes(`href="${sourcePageUrl}"`), `About has no link to ${sourcePageUrl}`);
  }
  assert.equal(sourcePages.length, multiRecipeSourceCount);
});

test('every recipe page carries search engine data that parses as a Recipe', () => {
  for (const page of listRecipePages()) {
    assert.equal(readJsonLd(page)['@type'], 'Recipe', page.url);
  }
});

test('a recipe that uses another recipe links to it, and the other one links back', () => {
  const parentUrl = '/recipes/chocolate-pot-de-creme/';
  const linkedUrl = '/recipes/oreo-cookie-crumble/';
  const parentPage = builtPages.find(page => page.url === parentUrl);
  const linkedPage = builtPages.find(page => page.url === linkedUrl);

  assert.ok(parentPage.content.includes(`href="${linkedUrl}"`), `${parentUrl} has no link to ${linkedUrl}`);
  assert.ok(linkedPage.content.includes(`href="${parentUrl}"`), `${linkedUrl} has no link to ${parentUrl}`);
});

test("every search.json entry has the documented shape", () => {
  const searchPage = builtPages.find((page) => page.url === "/search.json");
  assert.ok(searchPage, "no /search.json page");

  const entries = JSON.parse(searchPage.content);
  assert.ok(Array.isArray(entries));
  assert.equal(entries.length, listRecipePages().length);

  for (const entry of entries) {
    assert.deepEqual(Object.keys(entry), ["url", "title", "description", "tags", "seasons", "course", "ingredients", "time", "icon", "source", "authors", "cuisine", "diets"]);
    assert.ok(entry.url.startsWith("/recipes/"), entry.url);
    assert.ok(isNonEmptyString(entry.title), entry.url);
    assert.ok(isNonEmptyString(entry.description), entry.url);
    assert.ok(Array.isArray(entry.tags) && entry.tags.every((tag) => typeof tag === "string"), entry.url);
    assert.ok(entry.seasons.every((season) => entry.tags.includes(season)), entry.url);
    assert.ok(Array.isArray(entry.ingredients) && entry.ingredients.length > 0, entry.url);
    assert.ok(entry.ingredients.every((name) => typeof name === "string"), entry.url);
    assert.ok(typeof entry.course === "string" || entry.course === null, entry.url);
    assert.ok(isNonEmptyString(entry.time) || entry.time === null, entry.url);
    assert.ok(isNonEmptyString(entry.icon) || entry.icon === null, entry.url);
    assert.ok(entry.source === null || (isNonEmptyString(entry.source.name) && (isNonEmptyString(entry.source.book) || entry.source.book === null)), entry.url);
    assert.ok(Array.isArray(entry.authors) && entry.authors.every(isNonEmptyString), entry.url);
    assert.ok(isNonEmptyString(entry.cuisine) || entry.cuisine === null, entry.url);
    assert.ok(Array.isArray(entry.diets) && entry.diets.every((diet) => ["vegetarian", "vegan"].includes(diet)), entry.url);
  }
});

test('every page names its own address on the live site as canonical, except the 404', () => {
  const htmlPages = listHtmlPages();
  assert.ok(htmlPages.length > 0);
  assert.ok(htmlPages.some(page => page.url === '/404.html'), 'no page at /404.html');

  for (const page of htmlPages) {
    const match = page.content.match(/<link rel="canonical" href="([^"]*)">/);
    if (page.url === '/404.html') {
      assert.equal(match, null, 'the 404 page has a canonical link');
      continue;
    }
    assert.ok(match, `${page.url} has no canonical link`);
    assert.equal(match[1], `https://cookbook.talbs.me${page.url}`);
  }
});

test('every link to a page on this site leads to a page the build wrote', () => {
  const htmlPages = listHtmlPages();
  const builtUrls = new Set(builtPages.map(page => page.url));
  let checkedLinkCount = 0;

  for (const page of htmlPages) {
    for (const [, href] of page.content.matchAll(/href="(\/[^"]*)"/g)) {
      const address = href.split('#')[0].split('?')[0];
      if (address.startsWith('/assets/')) continue;
      assert.ok(builtUrls.has(address), `${page.url} links to ${href}, which isn't a built page`);
      checkedLinkCount += 1;
    }
  }
  assert.ok(checkedLinkCount > 0);
});

test("every recipe's source file is published unchanged as plain text, and its page points to it", () => {
  for (const page of listRecipePages()) {
    const recipeName = page.url.split('/')[2];
    const rawPage = builtPages.find(built => built.url === `/recipes/${recipeName}.txt`);
    assert.ok(rawPage, `no plain text file for ${page.url}`);
    assert.equal(rawPage.content, readFileSync(`recipes/${recipeName}.cook`, 'utf8'), recipeName);

    const match = page.content.match(/<link rel="alternate" type="text\/plain" title="Cooklang source" href="([^"]*)">/);
    assert.ok(match, `${page.url} has no alternate link`);
    assert.equal(match[1], `https://cookbook.talbs.me/recipes/${recipeName}.txt`);
  }
});

test('llms.txt lists every recipe once, each at the address of a file the build wrote', () => {
  const llmsPage = builtPages.find(page => page.url === '/llms.txt');
  assert.ok(llmsPage, 'no /llms.txt');

  const linkedAddresses = [...llmsPage.content.matchAll(/^- \[[^\]]+\]\(([^)]+)\): \S/gm)].map(match => match[1]);
  const builtAddresses = listRecipePages().map(page => `https://cookbook.talbs.me${page.url.replace(/\/$/, '.txt')}`);
  assert.deepEqual([...linkedAddresses].sort(), [...builtAddresses].sort());
  for (const address of linkedAddresses) {
    const builtUrl = address.replace('https://cookbook.talbs.me', '');
    assert.ok(builtPages.some(page => page.url === builtUrl), `${address} was not built`);
  }
});

test('sitemap.xml lists every page the build wrote that has a canonical address, and nothing else', () => {
  const sitemapPage = builtPages.find(page => page.url === '/sitemap.xml');
  assert.ok(sitemapPage, 'no /sitemap.xml');

  const listedAddresses = [...sitemapPage.content.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
  const pageAddresses = listHtmlPages()
    .filter(page => page.url !== '/404.html')
    .map(page => `https://cookbook.talbs.me${page.url}`);
  assert.deepEqual([...listedAddresses].sort(), [...pageAddresses].sort());
});

test('feed.xml lists at most 20 recipes, newest first, each linking to a page the build wrote', () => {
  const feedPage = builtPages.find(page => page.url === '/feed.xml');
  assert.ok(feedPage, 'no /feed.xml');

  const entries = [...feedPage.content.matchAll(/<entry>[\s\S]*?<link href="([^"]+)"\/>[\s\S]*?<updated>([^<]+)<\/updated>/g)];
  assert.ok(entries.length > 0 && entries.length <= 20, `feed has ${entries.length} entries`);

  const updatedTimes = entries.map(match => match[2]);
  assert.deepEqual(updatedTimes, [...updatedTimes].sort().reverse(), 'entries are not newest first');

  const pageAddresses = new Set(listHtmlPages().map(page => `https://cookbook.talbs.me${page.url}`));
  for (const [, link] of entries) {
    assert.ok(pageAddresses.has(link), `${link} isn't a page the build wrote`);
  }
});

test("What's New links to the same recipes as feed.xml, in the same order", () => {
  const feedPage = builtPages.find(page => page.url === '/feed.xml');
  const whatsNewPage = builtPages.find(page => page.url === '/whats-new/');
  assert.ok(whatsNewPage, 'no /whats-new/');

  const feedLinks = [...feedPage.content.matchAll(/<entry>[\s\S]*?<link href="https:\/\/cookbook\.talbs\.me([^"]+)"\/>/g)];
  const pageLinks = [...whatsNewPage.content.matchAll(/href="(\/recipes\/[^"]+)"/g)];
  assert.ok(feedLinks.length > 0);
  assert.deepEqual(
    pageLinks.map(match => match[1]),
    feedLinks.map(match => match[1])
  );
});

test('a recipe whose time is a range tells search engines the long end', () => {
  const expectedTotalTimes = [
    ['/recipes/chocolate-pot-de-creme/', 'PT18H'],
    ['/recipes/kare-raisu/', 'PT1H'],
  ];
  for (const [url, totalTime] of expectedTotalTimes) {
    assert.equal(readJsonLd(builtPages.find(page => page.url === url)).totalTime, totalTime, url);
  }
});

test("a step's note reaches search engines as a plain-text tip on that step", () => {
  const jsonLd = readJsonLd(builtPages.find(page => page.url === '/recipes/chocolate-pot-de-creme/'));
  const step = jsonLd.recipeInstructions.find(entry => entry.text.startsWith('Seal each jar'));
  assert.deepEqual(step.itemListElement.map(part => part['@type']), ['HowToDirection', 'HowToTip']);
  assert.equal(step.itemListElement[0].text, step.text);

  const tip = step.itemListElement[1].text;
  assert.ok(tip.startsWith('Fingertip Tight'), tip);
  assert.ok(tip.includes('Turn one-quarter more then stop.'), tip);
  assert.doesNotMatch(tip, /[<>*]|&\w+;/);
});

test("the site description's recipe count marker never reaches a built page unfilled", () => {
  const unfilledMarker = /(?<!\$)\{count\}/;
  for (const page of builtPages) {
    assert.ok(!unfilledMarker.test(page.content), `${page.url} still has {count} in it`);
  }
});

test("a stamped page names icons.js and webawesome.js by their content's hash, so a changed file gets a new address", async () => {
  const homePage = builtPages.find(page => page.url === '/');
  const stampedFolder = mkdtempSync(join(tmpdir(), 'cookbook-stamp-'));
  const rows = [
    { iconsFile: 'export default {"solid/crab":"<svg/>"};', webAwesomeFile: 'import icons from "/assets/icons.js";' },
    { iconsFile: 'export default {"solid/crab":"<svg/>","solid/fish":"<svg/>"};', webAwesomeFile: 'import icons from "/assets/icons.js";customElements;' },
  ];
  const iconsAddresses = new Set();
  const webAwesomeAddresses = new Set();
  for (const [index, { iconsFile, webAwesomeFile }] of rows.entries()) {
    const outputPath = join(stampedFolder, `${index}.html`);
    writeFileSync(outputPath, homePage.content);
    const iconsVersion = hashAssetVersion(iconsFile);
    const webAwesomeVersion = hashAssetVersion(webAwesomeFile);
    await stampAssetVersions([{ outputPath, content: homePage.content }], {
      '/assets/icons.js': iconsVersion,
      '/assets/webawesome.js': webAwesomeVersion,
    });
    const stampedPage = readFileSync(outputPath, 'utf8');
    const importMap = JSON.parse(stampedPage.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
    const scriptSource = stampedPage.match(/<script type="module" src="([^"]*)"/)[1];
    const preloadAddress = stampedPage.match(/<link rel="modulepreload" href="([^"]*)"/)[1];
    assert.equal(importMap['/assets/icons.js'], `/assets/icons.js?v=${iconsVersion}`);
    assert.equal(preloadAddress, importMap['/assets/icons.js']);
    assert.equal(importMap.webawesome, `/assets/webawesome.js?v=${webAwesomeVersion}`);
    assert.equal(scriptSource, importMap.webawesome);
    iconsAddresses.add(importMap['/assets/icons.js']);
    webAwesomeAddresses.add(importMap.webawesome);
  }
  assert.equal(iconsAddresses.size, rows.length);
  assert.equal(webAwesomeAddresses.size, rows.length);
});
