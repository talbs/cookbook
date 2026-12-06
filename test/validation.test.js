import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadRecipe } from '../lib/recipe.js';
import { ALLOWED_KEYS } from '../lib/validate-recipe.js';

const malformedRecipes = [
  ['parser-error.cook', /parser error/],
  ['missing-title.cook', /missing title/],
  ['empty-description.cook', /missing description/],
  ['colon-in-description.cook', /front matter didn't parse: look for a colon followed by a space in a value/],
  ['unknown-key.cook', /unknown front matter key "nutrition"/],
  ['no-steps.cook', /no steps/],
  ['no-ingredients.cook', /no ingredients/],
  ['bad-time.cook', /time "soon" isn't a time the parser understands/],
  ['bad-prep-time.cook', /prep time "soon" isn't a time the parser understands/],
  ['bad-source.cook', /source must have a name/],
  ['bad-tag.cook', /tag "Gluten Free" must be lowercase words joined by hyphens/],
  ['Bad Name.cook', /file name must be lowercase words joined by hyphens/],
  ['glyph-fraction.cook', /write 1\/2, not ½/],
  ['unnamed-timer.cook', /timer in step 1 has no name/],
  ['two-word-timer.cook', /timer "Rest Time" in step 1 must be one lowercase word, like bake or pressure-cook/],
  ['repeat-without-reference.cook', /"eggs" in step 2 is mentioned again: write @&eggs/],
  ['extra-without-plus-more.cook', /note on "basil" says "more for serving": start it "plus more" or "or more"/],
  ['title-list.cook', /title must be text/],
  ['author-map.cook', /author must be text/],
  ['diet-number.cook', /diet must be text or a list of text/],
  ['adapted-text.cook', /adapted must be true or false/],
  ['adapted-without-note.cook', /adapted needs a What's Changed note/],
  ['wrong-unit-case.cook', /unit "Tbsp" in step 1 isn't one Cooklang knows: write tbsp/],
  ['alias-key.cook', /write servings, not serves/],
  ['text-yield.cook', /yield "24 bars" must be an amount and unit/],
  ['time-and-prep.cook', /use time, or prep time and cook time, not both/],
  ['reserved-tag.cook', /tag "all" is reserved/],
  ['missing-linked-recipe.cook', /linked recipe "no-such-recipe" doesn't exist/],
  ['linked-recipe-in-subfolder.cook', /linked recipe "\.\/toppings\/good" must be written @\.\/good\{\}/],
  ['linked-recipe-without-braces.cook', /linked recipe "\.\/good" needs \{\} after it: write @\.\/good\{\}/],
  ['links-to-itself.cook', /linked recipe "links-to-itself" is this recipe/],
  ['missing-course.cook', /missing course/],
  ['bad-course.cook', /course "brunch" must be one of main, side, dessert, breakfast, drink, condiment/],
  ['bad-difficulty.cook', /difficulty "medium" must be easy, or left off/],
  ['wrong-season-word.cook', /tag "summer" isn't a season here: write early-summer, midsummer or late-summer/],
  ['year-round-tag.cook', /tag "year-round" isn't a season here: leave the season off \(no season tag means any time\)/],
  ['too-few-icons.cook', /icons must list exactly three names/],
  ['icons-text.cook', /icons must list exactly three names/],
  ['unknown-icon.cook', /icon "galric" isn't in lib\/icon-names\.js/],
  ['repeated-icon.cook', /icon "garlic" is listed twice/],
  ['missing-icons.cook', /missing icons/],
  ['missing-added.cook', /missing added/],
  ['bad-added.cook', /added "2026-02-30" must be the day the recipe was added, written YYYY-MM-DD/],
  ['updates-text.cook', /updates must be a list of \{ date, note \}/],
  ['update-on-added.cook', /update "2026-11-20" must be a day after added, written YYYY-MM-DD/],
  ['update-without-note.cook', /update on 2026-11-25 needs a note/],
  ['two-updates-same-day.cook', /two updates on 2026-11-25/],
  ['untitled-note.cook', /note "Soft butter means it dents when pressed\." needs a title and a body/],
  ['untitled-note-beside-titled.cook', /note "Soft butter dents when pressed\. Cold butter cracks\." needs a title and a body/],
  ['unknown-diet.cook', /diet "gluten-free" must be vegetarian or vegan/],
  ['both-diets.cook', /diet lists vegetarian and vegan: write diet: vegan \(vegan already counts as vegetarian\)/],
  ['diet-as-tag.cook', /tag "veggie" is a diet, not a tag: write diet: vegetarian/],
  ['vegan-links-unlabeled.cook', /diet is vegan, but linked recipe "good" isn't vegan/],
];

test('a malformed recipe fails to load and names its file', () => {
  for (const [fileName, expectedProblem] of malformedRecipes) {
    const inputPath = `test/fixtures/${fileName}`;
    assert.throws(
      () => loadRecipe(inputPath),
      error => error.message.includes(inputPath) && expectedProblem.test(error.message),
      `${fileName} should fail with ${expectedProblem}`
    );
  }

  for (const fileName of ['good.cook', 'canonical-keys.cook']) {
    assert.doesNotThrow(() => loadRecipe(`test/fixtures/${fileName}`), fileName);
  }
});

test('docs/recipe-format.md names every front matter key the build accepts', () => {
  const recipeFormat = readFileSync('docs/recipe-format.md', 'utf8');
  for (const key of ALLOWED_KEYS) {
    assert.ok(recipeFormat.includes(`\`${key}\``), `docs/recipe-format.md doesn't mention \`${key}\``);
  }
});
