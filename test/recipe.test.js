import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitNoteTitle } from '../lib/notes.js';
import { formatTimeSummary, loadRecipe, widenTimeForTimers } from '../lib/recipe.js';
import { singularizeName } from '../lib/singular.js';

test('the ingredient list adds up every mention of an ingredient', () => {
  const { recipe } = loadRecipe('test/fixtures/totals.cook');
  assert.deepEqual(
    recipe.ingredients.map(ingredient => ingredient.text),
    [
      '1 1/2 cups flour',
      '1 tbsp plus 1 tsp sugar',
      '3 eggs',
      '360 ml milk',
      '1/3 cup plus 2 tsp honey',
      '1 1/4 lb butter',
      '6 oz cheddar (shredded)',
      '1 1/2 kg potatoes',
      '1/4 cup parmesan (1 oz, grated)',
      '2 tbsp parsley (optional)',
      'Good Recipe',
    ]
  );
});

test('an ingredient measured in two sections gets a line in each, with that section\'s amount', () => {
  const { recipe } = loadRecipe('test/fixtures/section-totals.cook');
  assert.deepEqual(
    recipe.ingredients.map(ingredient => [recipe.sections[ingredient.firstUseSectionIndex].name, ingredient.text, ingredient.total ?? null]),
    [
      ['Topping', '2 tbsp butter (salted)', '1/3 cup plus 2 tsp'],
      ['Topping', '4 g sugar (1 tsp)', '204 g'],
      ['Topping', '60 g almonds', null],
      ['Topping', 'salt (flaky)', null],
      ['Topping', '2 eggs', '3'],
      ['Cake', '4 tbsp butter', null],
      ['Cake', '200 g sugar', null],
      ['Cake', '1 cup flour', null],
      ['Cake', '1/2 tsp salt', null],
      ['Cake', '1 egg', null],
      ['Cake', '2 tsp oil', '1/4 cup'],
      ['Glaze', '1 pinch salt', null],
      ['Glaze', '3 tbsp plus 1 tsp oil', null],
    ]
  );
});

test('search engines get one line per ingredient, added up across sections', () => {
  const { recipe } = loadRecipe('test/fixtures/section-totals.cook');
  assert.deepEqual(
    recipe.ingredientTotals.map(ingredient => ingredient.text),
    ['1/3 cup plus 2 tsp butter (salted)', '204 g sugar', '60 g almonds', '1/2 tsp, 1 pinch salt (flaky)', '3 eggs', '1 cup flour', '1/4 cup oil']
  );
});

test('a step that uses one of a counted ingredient names it in the singular', () => {
  const { recipe } = loadRecipe('test/fixtures/section-totals.cook');
  const steps = recipe.sections.flatMap(section =>
    section.blocks.filter(block => block.type === 'steps').flatMap(block => block.steps)
  );
  const eggLines = steps.flatMap(step => step.ingredients).filter(line => line.name.startsWith('egg'));
  assert.deepEqual(eggLines.map(line => line.text), ['2 eggs', '1 egg']);
});

test('a singular name keeps food words that only look plural', () => {
  const expectedSingulars = {
    'garlic cloves': 'garlic clove',
    'large eggs': 'large egg',
    'bay leaves': 'bay leaf',
    'russet potatoes': 'russet potato',
    'Oreo cookies': 'Oreo cookie',
    'jalapeño peppers': 'jalapeño pepper',
    'strawberries': 'strawberry',
    'molasses': 'molasses',
    'rolled oats': 'rolled oats',
    'fresh chives': 'fresh chives',
    'red pepper flakes': 'red pepper flakes',
    'black beans': 'black beans',
    'hummus': 'hummus',
    'asparagus': 'asparagus',
  };
  for (const [name, singular] of Object.entries(expectedSingulars)) assert.equal(singularizeName(name), singular);
});

test('a "plus more" note shows on the step that uses the extra, and in full on the ingredient list', () => {
  const { recipe } = loadRecipe('test/fixtures/plus-more.cook');
  const steps = recipe.sections.flatMap(section =>
    section.blocks.filter(block => block.type === 'steps').flatMap(block => block.steps)
  );
  const expectedDetailsPerStep = [
    [['pork', null], ['salt', null], ['black pepper', null], ['flour', '5 oz, plus more for dusting']],
    [['olive oil', 'fruity']],
    [['salt', 'to taste'], ['black pepper', 'to taste'], ['olive oil', null]],
    [['olive oil', 'for drizzling']],
  ];
  const shownDetailsPerStep = steps.map(step =>
    step.ingredients.map(line => [line.name, line.repeatSource?.label ?? line.note ?? null])
  );
  assert.deepEqual(shownDetailsPerStep, expectedDetailsPerStep);
  assert.deepEqual(
    recipe.ingredients.map(ingredient => ingredient.text),
    ['1 lb pork', '1 tsp salt (or more to taste)', '1/2 tsp black pepper (plus more to taste)', '1 cup flour (5 oz, plus more for dusting)', '3 tbsp olive oil (fruity, plus more for drizzling)']
  );
});

test('a timing total whose ends round to one figure reads as about that figure', () => {
  const rows = [
    [13, 15, 'about 15 min'],
    [24, 27, 'about 25 min'],
    [38, 44, '40–45 min'],
    [15, 15, '15 min'],
  ];
  for (const [low, high, shown] of rows) {
    assert.equal(formatTimeSummary(low, high), shown, `${low} to ${high} minutes`);
  }
});

test("a note's bold title splits from its body, and a note without one has no title", () => {
  const rows = [
    ['**Fingertip tight** — Turn until snug.', { title: 'Fingertip tight', rest: 'Turn until snug.' }],
    ['**Dialing it in**\n\n- Grind finer.\n\n- Grind coarser.', { title: 'Dialing it in', rest: '- Grind finer.\n\n- Grind coarser.' }],
    ['**Storing**', { title: 'Storing', rest: '' }],
    ['Rest the batter. It thickens as it sits.', null],
  ];
  for (const [note, expected] of rows) {
    assert.deepEqual(splitNoteTitle(note), expected, `note: ${note}`);
  }
});

test('a step gets a band for each timer worth counting down', () => {
  const { recipe } = loadRecipe('test/fixtures/timers.cook');
  const steps = recipe.sections.flatMap(section =>
    section.blocks.filter(block => block.type === 'steps').flatMap(block => block.steps)
  );
  const expectedBandsPerStep = [
    [['roast', true, 20, 20]],
    [['roast', true, 30, 40]],
    [['simmer', true, 10, 10]],
    [['rest', false, 0.5, 0.5]],
    [],
    [['chill', true, 480, 960]],
    [
      ['cook', true, 5, 6],
      ['cook', true, 1, 1],
    ],
    [['roast', true, 20, 20]],
    [],
  ];
  const shownBandsPerStep = steps.map(step =>
    step.bands.map(band => [band.name, band.isCountable, band.lowMinutes, band.highMinutes])
  );
  assert.deepEqual(shownBandsPerStep, expectedBandsPerStep);

  const bandIds = steps.flatMap(step => step.bands.map(band => band.id));
  assert.equal(new Set(bandIds).size, bandIds.length);
});

test("a recipe's stated time never promises less than its timers add up to", () => {
  const rows = [
    [600, { min: 570, max: 1050 }, { min: 600, max: 1080 }],
    [90, { min: 38, max: 44 }, { min: 90, max: 90 }],
    [145, { min: 1541, max: 1543 }, { min: 145, max: 145 }],
    [15, undefined, { min: 15, max: 15 }],
    [null, { min: 5, max: 10 }, null],
  ];
  for (const [stated, timerTotal, shown] of rows) {
    assert.deepEqual(widenTimeForTimers(stated, timerTotal), shown, `stated: ${stated}`);
  }
});

test("a recipe's search engine data carries its times, yield, credit and steps", () => {
  const { jsonLd } = loadRecipe('test/fixtures/search-engine-data.cook');
  assert.deepEqual(JSON.parse(jsonLd), {
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    name: 'Search Engine Data',
    description: 'A small test recipe with every field search engines read.',
    image: ['https://example.com/roast.jpg'],
    recipeCategory: 'main',
    recipeCuisine: 'Italian',
    suitableForDiet: ['https://schema.org/VeganDiet', 'https://schema.org/VegetarianDiet'],
    keywords: 'weeknight, roasting',
    recipeYield: '4 bowls',
    prepTime: 'PT20M',
    cookTime: 'PT1H10M',
    totalTime: 'PT1H30M',
    recipeIngredient: ['1 kg potatoes', '3 cloves garlic', '2 tbsp olive oil'],
    recipeInstructions: [
      {
        '@type': 'HowToSection',
        name: 'Prep',
        itemListElement: [{ '@type': 'HowToStep', text: 'Peel the potatoes and slice the garlic.' }],
      },
      {
        '@type': 'HowToSection',
        name: 'Roast',
        itemListElement: [
          { '@type': 'HowToStep', text: 'Toss everything in a roasting pan with the olive oil.' },
          { '@type': 'HowToStep', text: 'Roast for 1 hour until golden.' },
        ],
      },
    ],
    tool: ['roasting pan'],
    isBasedOn: 'https://example.com/roast',
    author: { '@type': 'Person', name: 'Test Cook' },
  });
});
