import { withoutRecipeCount } from '../../lib/site-description.js';
import { escapeHtml } from '../../lib/typeset.js';

const LAUNCH_DAY = '2026-11-20';
const MAX_ENTRIES = 20;

export function data() {
  return { permalink: '/feed.xml', layout: false, eleventyExcludeFromCollections: true };
}

// Noon UTC falls on the same calendar day from UTC−11 to UTC+11, so readers show the day the recipe was added.
function toTimestamp(day) {
  return `${day}T12:00:00Z`;
}

// collections.recipes is already in title order, and sort keeps that order among recipes added the same day.
function listNewestRecipes(recipes) {
  return recipes
    .filter(item => item.data.added !== LAUNCH_DAY)
    .sort((first, second) => second.data.added.localeCompare(first.data.added))
    .slice(0, MAX_ENTRIES);
}

function renderEntry(item, site, courseLabel) {
  const pageUrl = `${site.url}${item.url}`;
  const timestamp = toTimestamp(item.data.added);
  const facts = [courseLabel(item.data.course), item.data.timeLabel].filter(Boolean);
  const summary = `${item.data.description} ${facts.join(', ')}.`;
  return `  <entry>
    <title>${escapeHtml(item.data.title)}</title>
    <link href="${escapeHtml(pageUrl)}"/>
    <id>${escapeHtml(pageUrl)}</id>
    <published>${timestamp}</published>
    <updated>${timestamp}</updated>
    <summary>${escapeHtml(summary)}</summary>
  </entry>`;
}

export function render({ collections, site }) {
  const recipes = listNewestRecipes(collections.recipes);
  const newestDay = recipes[0]?.data.added ?? LAUNCH_DAY;
  const entries = recipes.map(item => renderEntry(item, site, this.courseLabel));
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>${escapeHtml(site.title)}</title>
  <subtitle>${escapeHtml(withoutRecipeCount(site.description))}</subtitle>
  <link href="${site.url}/feed.xml" rel="self" type="application/atom+xml"/>
  <link href="${site.url}/"/>
  <id>${site.url}/</id>
  <updated>${toTimestamp(newestDay)}</updated>
  <author><name>${escapeHtml(site.title)}</name></author>
  <icon>${site.url}/apple-touch-icon.png</icon>
${entries.join('\n')}
</feed>
`;
}
