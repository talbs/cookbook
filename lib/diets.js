export const DIET_NAMES = ['vegetarian', 'vegan'];
const DIET_LABELS = { vegetarian: 'Vegetarian', vegan: 'Vegan' };
const SCHEMA_DIET_URLS = { vegetarian: 'https://schema.org/VegetarianDiet', vegan: 'https://schema.org/VeganDiet' };

export function readWrittenDiets(metadata) {
  if (!metadata.has('diet')) return [];
  return [metadata.get('diet')].flat();
}

export function listDietsCountedFor(writtenDiets) {
  if (writtenDiets.includes('vegan')) return ['vegan', 'vegetarian'];
  if (writtenDiets.includes('vegetarian')) return ['vegetarian'];
  return [];
}

export function labelDiet(diet) {
  return DIET_LABELS[diet];
}

export function listSchemaDietUrls(diets) {
  return diets.map(diet => SCHEMA_DIET_URLS[diet]);
}

export function findLinkedDietProblems(writtenDiets, linkedRecipes) {
  const problems = [];
  for (const diet of writtenDiets) {
    for (const [name, linkedRecipe] of linkedRecipes) {
      if (!linkedRecipe.diets.includes(diet)) problems.push(`diet is ${diet}, but linked recipe "${name}" isn't ${diet}`);
    }
  }
  return problems;
}
