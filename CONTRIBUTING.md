# Contributing

Every recipe here was cooked in our kitchen first. Each one keeps its credit and a link back to where it started.

## Add a recipe

1. Make a file at `recipes/<slug>.cook`.
2. Write it. The [recipe format](docs/recipe-format.md) covers what the build checks. The [style guide](docs/style-guide.md) covers how recipes are written here.
3. Read it beside the recipe most like it, and match how that one is written. ([Copy rules](docs/style-guide.md#copy-rules))
4. Run `npm start` and look at the page.
5. Run `npm test`. It has to pass.
6. Open a pull request.

## The file name

The file name is the page's address (`recipes/pot-roast.cook` becomes `/recipes/pot-roast/`), so use lowercase words joined by hyphens. **Never rename it after you've shared a link.**

## Before you open a PR

- [ ] The title is the dish's name. ([Titles](docs/style-guide.md#titles))
- [ ] The description is one sentence with one hook. ([Descriptions](docs/style-guide.md#descriptions))
- [ ] Every tag is one of the allowed kinds, or there are none. ([Tags](docs/style-guide.md#tags), [Seasons](docs/style-guide.md#seasons))
- [ ] If there's a diet, the recipe fits it as written. ([Diet](docs/style-guide.md#diet))
- [ ] The credit is right, and an adapted recipe says what changed. ([Credit](docs/style-guide.md#credit))
- [ ] Times, servings and yield come from the source or the steps. ([Facts](docs/style-guide.md#facts))
- [ ] Repeated ingredients use `@&`, and every timer has a name. ([Marks](docs/recipe-format.md#marks))
- [ ] Sections and notes follow the rules for when to use them. ([Sections](docs/style-guide.md#sections), [Notes](docs/style-guide.md#notes))
- [ ] `added` is the day you added the recipe, as `YYYY-MM-DD`. ([Front matter keys](docs/recipe-format.md#front-matter-keys))
- [ ] If you changed how it's made, add an `updates` entry. ([Front matter keys](docs/recipe-format.md#front-matter-keys))
- [ ] Amounts, times and temperatures match the source. ([Copy rules](docs/style-guide.md#copy-rules))
- [ ] It's written like the recipe most like it. ([Copy rules](docs/style-guide.md#copy-rules))
- [ ] `npm test` passes. ([When the build fails](docs/recipe-format.md#when-the-build-fails))
