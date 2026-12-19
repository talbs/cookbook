import pluralize from 'pluralize';

// Foods that end in "s" but are measured, not counted. Without these, pluralize makes "molasses" one "molass".
const MEASURED_FOOD_WORDS = ['molasses', 'grits', 'oats', 'chives', 'greens', 'flakes', 'sprinkles', 'breadcrumbs', 'crumbs', 'noodles', 'capers', 'sprouts', 'beans', 'peas', 'lentils', 'chips', 'nibs', 'citrus', 'schmaltz'];
for (const word of MEASURED_FOOD_WORDS) pluralize.addUncountableRule(new RegExp(`\\b${word}$`, 'i'));

// pluralize turns every "-ies" into "-y", which makes one "cooky".
pluralize.addSingularRule(/(cook|brown|blond)ies$/i, '$1ie');
pluralize.addSingularRule(/chilies$/i, 'chili');

// A name is spelled for the recipe's total ("garlic cloves"), so a line that uses just one needs the singular.
export function singularizeName(name) {
  return pluralize.singular(name);
}
