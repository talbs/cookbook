import { LAUNCH_DAY } from '../../lib/feed.js';
import { withoutRecipeCount } from '../../lib/site-description.js';
import { escapeHtml } from '../../lib/typeset.js';

export function data() {
  return { permalink: '/feed.xml', layout: false, eleventyExcludeFromCollections: true };
}

// Noon UTC falls on the same calendar day from UTC−11 to UTC+11, so readers show the day the recipe was added.
function toTimestamp(day) {
  return `${day}T12:00:00Z`;
}

function summarize(entry, courseLabel) {
  if (entry.kind === 'update') return entry.note;
  const { description, course, timeLabel } = entry.recipe.data;
  const facts = [courseLabel(course), timeLabel].filter(Boolean);
  return `${description} ${facts.join(', ')}.`;
}

function renderEntry(entry, site, courseLabel) {
  const timestamp = toTimestamp(entry.date);
  return `  <entry>
    <title>${escapeHtml(entry.title)}</title>
    <link href="${escapeHtml(`${site.url}${entry.url}`)}"/>
    <id>${escapeHtml(`${site.url}${entry.id}`)}</id>
    <published>${timestamp}</published>
    <updated>${timestamp}</updated>
    <summary>${escapeHtml(summarize(entry, courseLabel))}</summary>
  </entry>`;
}

export function render({ collections, site }) {
  const feedEntries = collections.feedEntries;
  const newestDay = feedEntries[0]?.date ?? LAUNCH_DAY;
  const entries = feedEntries.map(entry => renderEntry(entry, site, this.courseLabel));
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
