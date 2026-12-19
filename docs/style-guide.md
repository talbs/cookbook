# Style guide

How recipes are written here. For what the build checks, see the [recipe format](recipe-format.md).

## Titles

- Use the dish's name, in title case.
- Drop a publication's branding and boasts ("The Best", "Perfect").
- Keep a name the dish is known by: `Magnolia Bakery's Banana Pudding`.

## Descriptions

One sentence, about 70 to 105 characters. It shows on the recipe's card, at the top of its page and in link previews.

- Say what the dish is in plain words. If the title doesn't explain itself (Kare Raisu), the description does.
- Give one hook: a technique, an odd ingredient or a wait.
- Tell the reader something the title doesn't.
- Use adjectives you could see or feel (charred, thin, crisp). Skip verdicts like "delicious". Two at most.
- Pick, don't list. Three named ingredients is the ceiling.
- No colon followed by a space. It breaks the front matter, and the build stops with `front matter didn't parse`.
- Most descriptions run "dish with a thing, done a certain way". Break that shape now and then so the list of recipes doesn't read like a template.
- Read the steps for the hook. Never invent a use or a fact.
- Keep the dish's own words for itself. Smash burgers are double-stacked, not "two thin patties".

A good one: `Instant ramen baked on a sheet pan until crisp, with hoisin-maple glazed tofu and baby bok choy.`

## Tags

- Stick to the kinds the `tags` row in [Front matter keys](recipe-format.md#front-matter-keys) lists. No ingredient tags (`chicken`) and no character tags (`spicy`).
- Tags are optional. Don't invent one to fill the line.
- A new method or gear tag also goes in `METHOD_TAGS` in `eleventy.config.js`. Without it, `/tags/` files the tag under Dishes.
- A family tag names the person a recipe was handed down by (`auntie-jeanie`). It also goes in `FAMILY_TAG_NAMES` in `eleventy.config.js`, with the name to print in its place. Without it, `/tags/` files the tag under Dishes and prints it as written.

## Seasons

- Season tags go on by hand. The `tags` row in [Front matter keys](recipe-format.md#front-matter-keys) has the names.
- Tag a season only when the dish belongs to one. No season tag means any time.
- `year-round` isn't a tag. The build stops on it.

## Diet

- A label describes the recipe as written. Not the version you'd make with a swap.
- Vegetarian means no meat, poultry, fish or gelatin, and no broth or fat made from them. Vegan means vegetarian with no dairy, eggs or honey too.
- Cheese rennet isn't checked. Neither is how sugar, wine or beer is made.
- Every marked ingredient counts, optional (`@?`) or not.
- Food a step tells you to put in or on the dish counts, marked or not ("top with whipped cream").
- The named ingredient decides. `@honey{}(or agave nectar)` is honey, so the recipe is vegetarian.
- Notes don't count, either way. A note that says how to make it vegan doesn't make it vegan.
- A recipe that uses another recipe takes on its ingredients. The build stops when they don't fit the label.
- Write the narrowest label that's true. `diet: vegan` already counts as vegetarian.
- Leave it off when the answer depends on which brand you buy (frozen dumplings, cake mix, croutons).
- These often hide meat or fish: Worcestershire, fish sauce, oyster sauce, gelatin, store-bought curry roux, broth.

## Credit

- `author` is who created the recipe. `source.author` is who wrote the article or book.
- `source.name` is the publication as it writes itself (`Serious Eats`, `NYT Cooking`), not a bare domain.
- Every recipe has a `source` unless it's our own.
- A family recipe with no outside source has no `source`. Its family tag is the credit.
- `adapted: true` means we changed the recipe. It needs a What's Changed note that says what.

People we know (family and friends) go by nickname only, anywhere a reader or a search engine can see it: notes, tags, page titles, addresses, share cards, `llms.txt` and the published recipe files. Published authors and sources keep their real names, because that's their credit.

A book from a publication or a kitchen is a `{ name, book }` map. `name` is the publication or kitchen, and `book` is the title.

```
source:
  name: America's Test Kitchen
  book: The Make-Ahead Cook
  url: https://bookshop.org/book/9781936493845
```

A book's `url` is its Bookshop.org page, written as `https://bookshop.org/book/` plus the ISBN-13. When Bookshop doesn't carry the book, link the publisher's page for it. Never link a book to Amazon.

When nobody but the author stands behind the book, the book's title is the `name` and the person goes in `author`.

```
author: J. Kenji López-Alt
source: The Food Lab
```

## Facts

- Set `cuisine` when the dish plainly has one, as a capitalized adjective (`Italian`, `Tex-Mex`). Leave it off otherwise.
- Times, servings and yield come from the source, or plainly from the steps. Never add up the timers, and never fill them in from memory.
- For `difficulty: easy` and `icons`, see their rows in [Front matter keys](recipe-format.md#front-matter-keys).

## Sections

- Use sections only when a recipe has parts you make separately, or phases with a wait between them. Name a part with a noun (`Sauce`) and a phase with one verb (`Marinate`).
- Don't label a part inside a step (`Make the dressing:`). Give it a section, or write it as a sentence.

## Notes

- A note after a step folds under it. Give it a bold title in title case, a dash, and at least one sentence: `> **Storing** — Keeps for 2 weeks.` Reach for Storing, Making Ahead, Serving, Swaps or Extras first. One idea per note. If skipping it breaks the step, it isn't a note. Put it in the step.
- A note before the recipe's first step shows under "Before You Start", in both modes. Keep it to what the cook does or buys before step 1 (wear gloves, get instant yeast). Give it a title like any other note. Reasons the method works go in `why` instead.
- Another way to cook a step goes under the first step it changes, never before the first step. Title it `No <Tool>` when the cook is missing equipment (`No Air Fryer`) and `<Method> Instead` when it's a choice (`Steaming Instead`). If it replaces more than that one step, the first sentence says what it replaces.
- A named variation (`Cheddar Cheese and Scallion Biscuits`) goes under the step it changes. Don't cite step numbers.
- An optional addition is always `Extras`, never a title of its own.
- Scaling the whole recipe is `Doubling` or `For <Number>` (`For Two`). The size of each piece is `Portioning`.
- A scaling note goes before the first step, so the cook reads it before measuring. If it changes one step's time, it goes under that step instead. `Portioning` goes under the step that divides the food.
- A What's Changed about one step goes under that step. One about the whole recipe goes after the last step.
- Notes after the last step go in this order: Serving, Storing, What's Changed.

## Timer names

- Name a timer with one lowercase verb for what's happening: `rise`, `simmer`, `bake`. Hyphenate a two-word verb: `pressure-cook`, `sous-vide`.
- When two things cook at the same time, a timer can take the thing's name, so the countdowns can be told apart. `~corn` runs while the chicken's `~char` and `~grill` do.
- For a wait under a minute that the cook can walk away from, use a name on the hands-off list in `lib/recipe.js` (`rest`, `cool`, `set`…). That name is what gives the step its wait marker in Cook mode.

## Copy rules

- Ingredient and cookware names are lowercase, except proper nouns (`Parmesan cheese`, `Dutch oven`).
- A piece of cookware's size goes in the step, right before the mark: `9-by-13-inch #baking dish{}`. Cook mode hides the Equipment list, so the step is where the cook reads it. A stand-in goes in the note, which shows in the Equipment list: `#jar lifter{}(or tongs)`.
- An ingredient's name agrees with the recipe's total, because it's spelled the same at every mention. One clove in the whole recipe is `garlic clove`. One clove now and two later is `garlic cloves` both times. Where a step or a section uses just one, the page prints the singular itself (`1 garlic clove`). If it gets a word wrong, fix the word in `lib/singular.js`.
- The source decides how specific an ingredient is (`unsalted butter`, `large eggs`). The cookbook decides how it's spelled. When the source's name is on the house list below, use the house name.
- House names: `black pepper` (not `pepper`), `cayenne pepper`, `scallions` (not `green onions`), `jalapeño peppers`, `apple cider vinegar`, `distilled white vinegar`, `vanilla extract`, `vanilla bean paste`, `granulated sugar` (not `white granulated sugar`), `all-purpose flour` (not `flour`), `neutral oil` (not `oil`), `toasted sesame oil`, `heavy cream`, `pumpkin pie spice`, `rice cake sticks`, `diced tomatoes`. Ground spices say so (`ground cumin`, `ground cinnamon`, `ground turmeric`). Fresh herbs are `fresh` plus the herb (`fresh cilantro`, `fresh mint`), and "leaves" goes in the note.
- Use American spelling. `chile` is the pepper. `chili` is the dish and the powder.
- Steps are full sentences.
- Before a recipe is done, read it beside the one most like it (the same kind of dish, or the same main ingredient). Match its wording for the same cookware, second units, notes and serving line. The source's own ingredient names stay.
- A copy edit never changes an amount, a time, a temperature or the order of steps.
