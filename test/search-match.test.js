import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findMatches, prepareEntries } from '../site/assets/search-match.js';

const entries = prepareEntries([
  { url: '/sauce/', title: 'Peruvian Green Sauce', description: 'Bright.', tags: ['condiments'], course: 'condiment', ingredients: ['jalapeños', 'cilantro'], source: { name: 'Skinnytaste', book: null }, authors: ['Gina Homolka'], cuisine: 'Peruvian' },
  { url: '/pickles/', title: 'Pickled Jalapeños', description: 'Quick.', tags: ['pickles'], course: 'condiment', ingredients: ['jalapeño peppers'], source: null, authors: [], cuisine: null },
  { url: '/tacos/', title: 'Cauliflower Tacos', description: 'Crisp.', tags: ['air-fryer'], course: 'main', ingredients: ['cauliflower'], source: { name: 'Fryer Press', book: 'Taco Nights' }, authors: [], cuisine: 'Mexican' },
  { url: '/ziti/', title: 'Baked Ziti', description: 'Cheesy weeknight pasta.', tags: [], course: 'main', ingredients: ['ziti'], source: { name: 'NYT Cooking', book: null }, authors: ['Sohla El-Waylly'], cuisine: 'Italian' },
]);

test('findMatches orders and explains matches', () => {
  const rows = [
    { query: 'jalapeno', urls: ['/pickles/', '/sauce/'], reasons: ['', 'has jalapeños'] },
    { query: 'air fryer', urls: ['/tacos/'], reasons: ['tagged air fryer'] },
    { query: 'TACOS cauli', urls: ['/tacos/'], reasons: [''] },
    { query: 'weeknight', urls: ['/ziti/'], reasons: [''] },
    { query: 'main', urls: ['/tacos/', '/ziti/'], reasons: ['', ''] },
    { query: 'ziti kale', urls: [], reasons: [] },
    { query: '   ', urls: [], reasons: [] },
    { query: 'c++ (\\', urls: [], reasons: [] },
    { query: 'nights', urls: ['/tacos/'], reasons: ['from Fryer Press'] },
    { query: 'sohla', urls: ['/ziti/'], reasons: ['by Sohla El-Waylly'] },
    { query: 'italian', urls: ['/ziti/'], reasons: ['is Italian'] },
    { query: 'fryer', urls: ['/tacos/'], reasons: ['tagged air fryer'] },
  ];
  for (const { query, urls, reasons } of rows) {
    const matches = findMatches(entries, query);
    assert.deepEqual(matches.map(match => match.entry.url), urls, `urls for "${query}"`);
    assert.deepEqual(matches.map(match => match.reason), reasons, `reasons for "${query}"`);
  }
});
