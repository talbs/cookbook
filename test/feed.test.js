import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listFeedEntries } from '../lib/feed.js';

function makeItem(slug, added, updates = []) {
  return { url: `/recipes/${slug}/`, data: { title: slug, added, updates } };
}

function makeFillers(days) {
  return days.map(day => makeItem(`filler-${day}`, day));
}

test('the feed keeps the 20 newest entries, leaves out launch day and gives each update its own id', () => {
  const items = [
    makeItem('apple-pie', '2026-11-20', [{ date: '2026-12-10', note: 'Bakes 10 minutes longer.' }]),
    makeItem('zucchini-bread', '2026-12-05'),
    makeItem('biscuits', '2026-12-05'),
    ...makeFillers(['2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27']),
    ...makeFillers(['2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']),
    ...makeFillers(['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09']),
  ];

  const entries = listFeedEntries(items).map(entry => [entry.id, entry.date]);

  assert.deepEqual(entries, [
    ['/recipes/apple-pie/#updated-2026-12-10', '2026-12-10'],
    ['/recipes/filler-2026-12-09/', '2026-12-09'],
    ['/recipes/filler-2026-12-08/', '2026-12-08'],
    ['/recipes/filler-2026-12-07/', '2026-12-07'],
    ['/recipes/filler-2026-12-06/', '2026-12-06'],
    ['/recipes/biscuits/', '2026-12-05'],
    ['/recipes/zucchini-bread/', '2026-12-05'],
    ['/recipes/filler-2026-12-04/', '2026-12-04'],
    ['/recipes/filler-2026-12-03/', '2026-12-03'],
    ['/recipes/filler-2026-12-02/', '2026-12-02'],
    ['/recipes/filler-2026-12-01/', '2026-12-01'],
    ['/recipes/filler-2026-11-30/', '2026-11-30'],
    ['/recipes/filler-2026-11-29/', '2026-11-29'],
    ['/recipes/filler-2026-11-28/', '2026-11-28'],
    ['/recipes/filler-2026-11-27/', '2026-11-27'],
    ['/recipes/filler-2026-11-26/', '2026-11-26'],
    ['/recipes/filler-2026-11-25/', '2026-11-25'],
    ['/recipes/filler-2026-11-24/', '2026-11-24'],
    ['/recipes/filler-2026-11-23/', '2026-11-23'],
    ['/recipes/filler-2026-11-22/', '2026-11-22'],
  ]);
});
