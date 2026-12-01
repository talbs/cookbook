export const LAUNCH_DAY = '2026-11-20';
const MAX_ENTRIES = 20;
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

// Dates stay YYYY-MM-DD strings: handing one to Date can shift it a day in time zones west of UTC.
export function nameDay(day) {
  const [, month, dayOfMonth] = day.split('-').map(Number);
  return `${MONTH_NAMES[month - 1]} ${dayOfMonth}`;
}

function listEntriesForRecipe(item) {
  const { title, added, updates } = item.data;
  const entries = [];
  if (added !== LAUNCH_DAY) {
    entries.push({ kind: 'new', date: added, title, url: item.url, id: item.url, recipe: item, note: null });
  }
  for (const update of updates) {
    entries.push({
      kind: 'update',
      date: update.date,
      title: `${title}, Updated`,
      url: item.url,
      id: `${item.url}#updated-${update.date}`,
      recipe: item,
      note: update.note,
    });
  }
  return entries;
}

function compareNewestFirst(first, second) {
  return second.date.localeCompare(first.date) || first.title.localeCompare(second.title);
}

export function listFeedEntries(items) {
  return items.flatMap(listEntriesForRecipe).sort(compareNewestFirst).slice(0, MAX_ENTRIES);
}
