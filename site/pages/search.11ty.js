import { curlQuotes } from '../../lib/typeset.js';

export function data() {
  return { permalink: '/search.json', eleventyExcludeFromCollections: true };
}

function listIngredientNames(recipe) {
  return [...new Set(recipe.ingredientTotals.map(ingredient => curlQuotes(ingredient.name)))];
}

function describeSource(source) {
  if (!source) return null;
  return { name: curlQuotes(source.name), book: source.book ? curlQuotes(source.book) : null };
}

function listAuthors(data) {
  const names = [data.author, data.source?.author].filter(Boolean);
  return [...new Set(names.map(curlQuotes))];
}

export function render({ collections }) {
  const entries = collections.recipes.map(item => ({
    url: item.url,
    title: curlQuotes(item.data.title),
    description: item.data.description,
    tags: item.data.tags,
    seasons: this.seasonTags(item.data.tags),
    course: item.data.course,
    ingredients: listIngredientNames(item.data.recipe),
    time: item.data.timeLabel ?? null,
    icon: item.data.icons?.[0] ?? null,
    source: describeSource(item.data.source),
    authors: listAuthors(item.data),
    cuisine: item.data.cuisine ?? null,
    diets: item.data.diets,
  }));
  return JSON.stringify(entries);
}
