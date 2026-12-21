import assert from 'node:assert/strict';
import { test } from 'node:test';
import { curlQuotes, typesetHtml } from '../lib/typeset.js';

test('quotes and apostrophes turn curly, and inch and foot marks stay straight', () => {
  const rows = [
    ["Don't toss it. It's good.", 'Don’t toss it. It’s good.'],
    ["confectioners' sugar", 'confectioners’ sugar'],
    ['until "fingertip tight"', 'until “fingertip tight”'],
    ['("loosely packed")', '(“loosely packed”)'],
    ['a 9" pan', 'a 9" pan'],
    ["a board 2' long", "a board 2' long"],
  ];
  for (const [written, shown] of rows) assert.equal(curlQuotes(written), shown);
  assert.equal(
    typesetHtml("<p>until <em>tight</em>&quot; and it's</p>"),
    '<p>until <em>tight</em>” and it’s</p>'
  );
});
