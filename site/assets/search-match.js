// Lowercase with accents removed, so "jalapeno" finds "Jalapeños". Pages show curly apostrophes and the search data keeps straight ones, so both count as one.
export function simplify(text) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').replaceAll('’', "'").toLowerCase();
}

// Browser scripts can't import from lib/, so the words people type for each diet live here.
const DIET_SEARCH_WORDS = { vegan: ['vegan', 'plant-based'], vegetarian: ['vegetarian', 'veggie', 'meatless'] };

// Whole words only. As fragments they would take over other searches: "egg" is inside veggie, "meat" inside meatless.
function findDietNamedBy(entry, term) {
  return entry.diets.find(diet => (DIET_SEARCH_WORDS[diet] ?? []).some(word => word.split('-').includes(term)));
}

export function prepareEntries(entries) {
  const prepared = [];
  for (const entry of entries) {
    const diets = entry.diets ?? [];
    const sourceWords = entry.source ? [entry.source.name, entry.source.book ?? ''] : [];
    const words = [entry.title, entry.description, entry.course ?? '', ...entry.tags, ...entry.ingredients, ...sourceWords, ...entry.authors, entry.cuisine ?? ''];
    prepared.push({
      ...entry,
      diets,
      simpleTitle: simplify(entry.title),
      simpleIngredients: entry.ingredients.map(simplify),
      simpleTags: entry.tags.map(simplify),
      simpleSource: simplify(sourceWords.join(' ')),
      simpleAuthors: entry.authors.map(simplify),
      simpleCuisine: simplify(entry.cuisine ?? ''),
      searchText: simplify(words.join(' ')),
    });
  }
  return prepared;
}

function splitIntoTerms(query) {
  return simplify(query).split(/\s+/).filter(Boolean);
}

function explainMatch(entry, terms) {
  for (const term of terms) {
    if (entry.simpleTitle.includes(term)) continue;
    const namedDiet = findDietNamedBy(entry, term);
    if (namedDiet) return `is ${namedDiet}`;
    const ingredientIndex = entry.simpleIngredients.findIndex(name => name.includes(term));
    if (ingredientIndex !== -1) return `has ${entry.ingredients[ingredientIndex]}`;
    const tagIndex = entry.simpleTags.findIndex(name => name.includes(term));
    if (tagIndex !== -1) return `tagged ${entry.tags[tagIndex].replaceAll('-', ' ')}`;
    if (entry.simpleSource.includes(term)) return `from ${entry.source.name}`;
    const authorIndex = entry.simpleAuthors.findIndex(name => name.includes(term));
    if (authorIndex !== -1) return `by ${entry.authors[authorIndex]}`;
    if (entry.simpleCuisine.includes(term)) return `is ${entry.cuisine}`;
    return '';
  }
  return '';
}

export function findMatches(prepared, query) {
  const terms = splitIntoTerms(query);
  if (terms.length === 0) return [];
  const titleMatches = [];
  const otherMatches = [];
  for (const entry of prepared) {
    if (!terms.every(term => entry.searchText.includes(term) || findDietNamedBy(entry, term))) continue;
    const isTitleMatch = terms.every(term => entry.simpleTitle.includes(term));
    if (isTitleMatch) titleMatches.push({ entry, reason: '' });
    else otherMatches.push({ entry, reason: explainMatch(entry, terms) });
  }
  return [...titleMatches, ...otherMatches];
}
