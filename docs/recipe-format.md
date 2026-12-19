# Recipe format

What the build checks: the file, its front matter and its marks. For how recipes are written here, see the [style guide](style-guide.md).

## A complete small recipe

Recipes are written in [Cooklang](https://cooklang.org). A complete small one:

```
---
title: Brown Butter Shortbread
description: Crisp shortbread made with browned butter.
tags: [cookies, baking]
course: dessert
author: Jane Baker
source:
  name: Example Kitchen
  url: https://example.com/shortbread
  author: Sam Writer
adapted: true
servings: 8
yield: 16%cookies
time: 1h30m
---

= Dough

Brown the @unsalted butter{227%g}(16 tbsp) in a #small saucepan{}, then cool for ~cool{20%minutes}.

> Brown butter smells nutty when it's ready.

Beat the browned @&unsalted butter{} with @sugar{100%g}(1/2 cup) and @flour{240%g}(2 cups), then bake at 325°F (165°C) for ~bake{25%minutes}.
```

## Front matter keys

These are [Cooklang's canonical keys](https://cooklang.org/docs/conventions/), so a recipe written here works in other Cooklang apps too.

| Key           | Required | What it holds                                                                                                                                                                                                                                                                                                                                               |
| ------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`       | yes      | The recipe's name                                                                                                                                                                                                                                                                                                                                           |
| `description` | yes      | One sentence, about 70 to 105 characters. See [Descriptions](style-guide.md#descriptions)                                                                                                                                                                                                                                                                   |
| `tags`        | no       | A list: `[cookies, baking]`, in lowercase words joined by hyphens. Four kinds: dish type (`pasta`), method or gear (`sheet-pan`), season, and family. A family tag (`auntie-jeanie`) names the person a recipe was handed down by. The seasons are `spring`, `summer`, `fall` and `winter`. `all` and `recipes` are taken |
| `course`      | yes      | One of `main`, `side`, `dessert`, `breakfast`, `drink`, `condiment`                                                                                                                                                                                                                                                                                         |
| `cuisine`     | no       | `French`, `Mexican`. Shows with the recipe's other facts                                                                                                                                                                                                                                                                                                    |
| `author`      | no       | Who created the recipe                                                                                                                                                                                                                                                                                                                                      |
| `source`      | no       | A name, a URL, or `{ name, url, author, book }`. `author` is who wrote the article or book. `book` is the book's title, shown after the name                                                                                                                                                                                                                |
| `adapted`     | no       | `true` shows "Adapted from" instead of "Source:". This one is ours, not Cooklang's                                                                                                                                                                                                                                                                          |
| `servings`    | no       | How many it serves                                                                                                                                                                                                                                                                                                                                          |
| `yield`       | no       | What it makes, as an amount and unit: `16%cookies`, or a list: `[500%ml, 350%g]`                                                                                                                                                                                                                                                                            |
| `time`        | no       | Total time: `1h30m`, `45m`. Use this, or `prep time` and `cook time`, not both                                                                                                                                                                                                                                                                              |
| `prep time`   | no       | Prep time only: `15m`                                                                                                                                                                                                                                                                                                                                       |
| `cook time`   | no       | Cooking time only: `1h`. With prep time, the page shows both and the total goes to search engines                                                                                                                                                                                                                                                           |
| `image`       | no       | An image URL, or a list of them. Not shown on the page. Search engines need one to show a recipe card                                                                                                                                                                                                                                                       |
| `diet`        | no       | `vegetarian` or `vegan`. Shows on the recipe, in search and on the diet's page. See [Diet](style-guide.md#diet)                                                                                                                                                                                                                                             |
| `difficulty`  | no       | `easy`, or leave it off. Easy means few steps and little hands-on work. Gear like a food processor or pressure cooker is fine. Shows with the recipe's other facts                                                                                                                                                                                          |
| `locale`      | no       | `en_GB`. Not used yet                                                                                                                                                                                                                                                                                                                                       |
| `why`         | no       | Why the method works, as a list of sentences. Shows under "Why It Works" in Overview only. This one is ours, not Cooklang's                                                                                                                                                                                                                                 |
| `icons`       | yes      | Three Font Awesome icon names, most defining first: `[pepper-hot, garlic, bowl-hot]`. Shown on the recipe's card and on the rule above its credits. New names go in `lib/icon-names.js` first, and the next build fetches them from Font Awesome (see the README). This one is ours, not Cooklang's                                                         |
| `added`       | yes      | The day the recipe was added, as `YYYY-MM-DD`. The newest recipes go in the feed. This one is ours, not Cooklang's                                                                                                                                                                                                                                          |
| `updates`     | no       | A list of `{ date, note }`, for a change big enough that someone who printed the old version would cook it differently: `[{ date: 2026-12-01, note: Bakes 10 minutes longer. }]`. The date comes after `added`, one update a day. The note is one sentence. Each one goes in the feed. This one is ours, not Cooklang's                                     |

Cooklang also accepts other names for some keys (`serves`, `category`, `introduction`, `time required`, `duration`, `images`, `picture`, `pictures`). The build asks for the names above so every page reads the same key. Any other key stops the build.

## Marks

- One paragraph per step, with a blank line between steps.
- `@name{amount%unit}` for an ingredient, in the step that uses it. Each step carries the amount that step uses.
- **Mentioning an ingredient again? Write `@&name`.** The `&` is what adds the amounts together on the ingredient list (`@&sugar{50%g}`). When the recipe has sections, the list adds up each section on its own, so sugar measured in the topping and in the cake gets a line under each. The first of those lines also says the whole amount (`204 g in all`), and search engines get the one total. A repeat can't have its own note in parentheses.
- Names with more than one word need braces even with no amount: `@&egg yolks{}`.
- Keep the name identical every time, or the list splits it into two lines.
- `#name{}` for cookware. This builds the Equipment list. A count and a note in parentheses show there too: `#canning jars{5}(8 oz, with lids)`. Repeats work the same way: `#&bowl{}`.
- Every timer gets a one-word name: `~bake{20%minutes}`, `~chill{24-36%hours}`. Timers know seconds, minutes, hours and days. Write longer waits as plain words ("at least 1 week").
- A second unit or a count goes in the note: `@egg yolks{110%g}(4 oz, about 7)`.
- Extra beyond the amount is its own part of the note, starting `plus more` or `or more`: `@flour{2%cup}(sifted, plus more for dusting)`. Cook mode shows it on the later step that uses the extra (`@&flour{}`). Other wordings stop the build.
- `@./other-recipe{}` uses another recipe as an ingredient. Write the other recipe's file name. The page shows its title as a link, and the other recipe's page says where it's used. `@?./other-recipe{}` marks it optional.
- `= Name` starts a section. `>` starts a note, which can use Markdown links and bold.
- A note after a step needs a bold title, a dash and a body, or the build stops.
- Type `1/2`, not `½`.
- Temperatures go in the step text as `350°F (175°C)`.

Sections and notes also have rules for when to use them and how to name them. See [Sections](style-guide.md#sections) and [Notes](style-guide.md#notes) in the style guide.

## Units

Weigh it → grams. Pour it → volume. Under a tablespoon → spoons. Buy it by the pound → pounds.

Use these spellings, in lowercase: `tsp`, `tbsp`, `cup`, `oz`, `lb`, `g`, `kg`, `ml`. Cooklang reads `Tbsp` or `T` as a different unit, so the build stops on them. Cans are `{1%can}` with the size in the note: `@pinto beans{1%can}(15 oz, rinsed)`.

The page prints every amount in one style: `1/2 cup`, `2 cups`, `1 1/2 tsp`, `12–14 minutes`. When an ingredient is measured in several steps of a section, the ingredient list adds them up into kitchen measures (`2 tsp` and `10 tsp` show as `1/4 cup`). Notes are printed as written, so write them the same way.

## Bringing one in from somewhere else

A recipe pasted from Paprika, a web page or another Cooklang cookbook won't build as it arrives. That's on purpose. Here's what usually needs changing:

| It arrives as                        | Change it to                                    |
| ------------------------------------ | ----------------------------------------------- |
| `serves`, `category`, `introduction` | `servings`, `course`, `description`             |
| `time required`, `duration`          | `time`                                          |
| `yield: 24 bars`                     | `yield: 24%bars`                                |
| `nutrition`, `calories`              | Delete it                                       |
| `tags: soup, winter`                 | `tags: [soup, winter]`                          |
| `>> key: value` lines                | Front matter between `---` lines                |
| A separate ingredient list           | Marks inside the steps that use each ingredient |
| `~{5%minutes}`                       | A named timer: `~rest{5%minutes}`               |
| `½`, `¼`                             | `1/2`, `1/4`                                    |
| The same ingredient twice            | `@&name` on the second mention                  |

## When the build fails

The build names the file and says what's wrong. What each message means:

| Message                                               | Fix                                                                                                                                                                                    |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `file name must be lowercase words joined by hyphens` | Rename the file: `Mom's Chili.cook` becomes `moms-chili.cook`                                                                                                                          |
| `parser error: ...`                                   | A Cooklang mistake. The message quotes the line. Common ones: a repeat with a note, a `@&` with no earlier mention, a timer in cups                                                    |
| `parser error: unreachable`                           | The parser crashed. Look for a mark with no amount, like `~rest` or `@{1%cup}`                                                                                                         |
| `front matter didn't parse`                           | A value has a colon followed by a space, so YAML reads it as a new key. Reword it without the colon, or quote it: `title: "Pasta: The Easy Way"`                                       |
| `note "..." needs a title and a body`                 | Start the note with a bold title and a dash: `> **Storing** — Keeps for 2 weeks.`                                                                                                      |
| `note on "..." says "..."`                            | Start that part of the note with `plus more` or `or more`: `more for serving` becomes `plus more for serving`                                                                          |
| `missing title` / `missing description`               | Add the key                                                                                                                                                                            |
| `missing course`                                      | Add `course:` with one of the six courses in the table above                                                                                                                           |
| `course "..." must be one of ...`                     | Pick one of the six the message lists: `brunch` becomes `breakfast`                                                                                                                    |
| `missing icons`                                       | Add three names from `lib/icon-names.js`                                                                                                                                               |
| `icons must list exactly three names`                 | List three names                                                                                                                                                                       |
| `icon "..." isn't in lib/icon-names.js`               | Check the spelling, or add the name to `lib/icon-names.js`. The build stops if Font Awesome has no icon by that name                                                                   |
| `icon "..." is listed twice`                          | Pick a different third icon                                                                                                                                                            |
| `missing added`                                       | Add `added:` with today's date: `added: 2026-11-30`                                                                                                                                    |
| `added "..." must be the day the recipe was added`    | Write a real date, today or earlier, as `YYYY-MM-DD`                                                                                                                                   |
| `updates must be a list of { date, note }`            | Write each update as a `date` and a `note`, and nothing else, under a dash                                                                                                             |
| `update "..." must be a day after added`              | Write a real date after `added`, today or earlier, as `YYYY-MM-DD`                                                                                                                     |
| `update on ... needs a note`                          | Add a `note:`, one sentence on what changed in how you make it                                                                                                                         |
| `two updates on ...`                                  | Fold them into one note                                                                                                                                                                |
| `difficulty "..." must be easy, or left off`          | Write `difficulty: easy`, or delete the line                                                                                                                                           |
| `tag "..." isn't a season here`                       | Use the season the message gives: `autumn` becomes `fall`, `midsummer` becomes `summer`. `year-round` comes off, because no season tag means any time |
| `unknown front matter key "..."`                      | Fix the typo, or move it to a key from the table above                                                                                                                                 |
| `write servings, not serves` (or another name)        | Rename the key to the one the message gives                                                                                                                                            |
| `time "..." isn't a time the parser understands`      | Write it like `1h30m`. The same goes for `prep time` and `cook time`                                                                                                                   |
| `use time, or prep time and cook time, not both`      | Keep `time` alone, or split it into `prep time` and `cook time`                                                                                                                        |
| `yield "..." must be an amount and unit`              | `yield: 24 bars` becomes `yield: 24%bars`                                                                                                                                              |
| `source must have a name`                             | Add `name` to the `{ name, url }` map, or write the source as plain text                                                                                                               |
| `source ... must be text`                             | Each part of the `{ name, url, author, book }` map is one plain value, not a list                                                                                                      |
| `diet must be text or a list of text` (or `image`)    | `diet: vegetarian` or `diet: vegan`                                                                                                                                                    |
| `diet "..." must be vegetarian or vegan`              | Write `diet: vegetarian` or `diet: vegan`, lowercase. Leave any other diet off                                                                                                         |
| `diet lists vegetarian and vegan`                     | Write `diet: vegan` alone. Vegan already counts as vegetarian                                                                                                                          |
| `tag "..." is a diet, not a tag`                      | Take the tag off and write the diet the message gives: `veggie` becomes `diet: vegetarian`                                                                                             |
| `diet is ..., but linked recipe "..." isn't ...`      | This recipe uses one that doesn't fit the diet. Label that one, or change this one's diet                                                                                              |
| `tag "..." is reserved by the site`                   | The site already uses that name for one of its own lists (all of them are in `RESERVED_TAGS` in `lib/validate-recipe.js`). Pick another tag                                            |
| `title must be text` (or another key)                 | Write one plain value: `author: Jacques Torres`, not a list or a `{ name, url }` map. Quote a number: `title: "1984"`                                                                  |
| `adapted must be true or false`                       | `adapted: true`, with no quotes                                                                                                                                                        |
| `adapted needs a What's Changed note`                 | Add a note after a step that says what changed from the source: `> **What's Changed** — Less sugar.` Or take `adapted: true` off                                                       |
| `recipes go directly in recipes/`                     | Move the file out of the subfolder (or out of the stray folder) into `recipes/`                                                                                                        |
| `tag "..." must be lowercase words joined by hyphens` | `Gluten Free` becomes `gluten-free`                                                                                                                                                    |
| `write 1/2, not ½`                                    | Swap the glyph for typed digits                                                                                                                                                        |
| `timer in step N has no name`                         | `~{5%minutes}` becomes `~rest{5%minutes}`                                                                                                                                              |
| `timer "..." in step N must be one lowercase word`    | `~rest time{5%minutes}` becomes `~rest{5%minutes}`. Two words join with a hyphen: `~pressure-cook{30%minutes}`                                                                         |
| `unit "..." in step N isn't one Cooklang knows`       | Use the spelling the message gives: `Tbsp` becomes `tbsp`, `T` becomes `tbsp`, `lbs` becomes `lb`                                                                                      |
| `"..." in step N is mentioned again: write @&...`     | Add `&` to the repeat                                                                                                                                                                  |
| `linked recipe "..." doesn't exist`                   | The `@./name{}` mark points at a file that isn't in `recipes/`. Fix the spelling, or add the recipe                                                                                    |
| `linked recipe "..." must be written @./name{}`       | Drop the folder from the mark. Every recipe sits directly in `recipes/`                                                                                                                |
| `linked recipe "..." needs {} after it`               | `@./name` becomes `@./name{}`. Without the braces the mark prints as typed                                                                                                             |
| `linked recipe "..." is this recipe`                  | A recipe can't use itself. Point the mark at the other recipe                                                                                                                          |
| `no steps` / `no ingredients`                         | The recipe needs at least one step and one `@` ingredient                                                                                                                              |

Warnings print during the build but don't stop it.
