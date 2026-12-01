const COUNT_MARKER = '{count}';

export function withRecipeCount(description, recipeCount) {
  return description.replace(COUNT_MARKER, recipeCount);
}

export function withoutRecipeCount(description) {
  return description.replace(`${COUNT_MARKER} `, '');
}
