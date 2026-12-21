# Agents

Notes for any coding agent working in this repo.

- Recipes follow [CONTRIBUTING.md](CONTRIBUTING.md), including its checklist.
- Run `npm test` before calling a recipe done. It has to pass.
- Never change an amount, a time or a temperature from a source without saying so.
- Never rename a file in `recipes/`. The file name is the recipe's address.
- Running the site and the project layout are in [README.md](README.md).

## CSS

`site/assets/site.css` follows these. Keep them when you add a rule.

- Write every breakpoint in range syntax: `(width >= 48rem)`, never `(min-width: 48rem)`.
- A rule with a single selector keeps its own breakpoints, states and pseudo-elements inside it (`@media`, `&:hover`, `&::before`).
- Never nest under a pseudo-element or under a comma-separated selector list.
- Each breakpoint lives in one place. Don't leave a flat copy of a query that's already nested.
- Leave a rule flat when nesting it would move it past another rule of equal specificity. Moving it changes which one wins.
- `npm run lint:css` checks the rules a linter can check. CI runs it on every pull request.
