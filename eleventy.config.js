import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { transform } from 'lightningcss';
import { stampAssetVersions } from './lib/asset-version.js';
import { writeIconBundle } from './lib/icons.js';
import { minutesToIsoDuration } from './lib/json-ld.js';
import { listFeedEntries, nameDay } from './lib/feed.js';
import { loadRecipe } from './lib/recipe.js';
import { DIET_NAMES, labelDiet } from './lib/diets.js';
import { writeWebAwesomeBundle, writeWebAwesomeStylesheet } from './lib/webawesome-bundle.js';
import { CARD_HEIGHT, CARD_WIDTH, describeShareCard, nameShareCard, writeShareCards } from './lib/share-card.js';
import { withRecipeCount, withoutRecipeCount } from './lib/site-description.js';
import { loadTitleKerning } from './lib/title-kerning.js';
import {
  curlQuotes,
  showPlainLetters,
  tightenTitleApostrophes,
  keepHyphenatedWordsWhole,
  keepLastWordsTogether,
  typesetText
} from './lib/typeset.js';
import { COURSES, RESERVED_TAGS, SEASON_NAMES, labelCourse } from './lib/validate-recipe.js';
import site from './site/_data/site.json' with { type: 'json' };

if (existsSync('.env')) process.loadEnvFile();

const COURSE_HEADINGS = {
  main: 'Mains',
  side: 'Sides',
  dessert: 'Desserts',
  breakfast: 'Breakfast',
  drink: 'Drinks',
  condiment: 'Condiments',
};
// Tags that say how a recipe is cooked. Seasons come from the validator's list, family tags from FAMILY_TAG_NAMES; every other tag names a kind of dish.
const METHOD_TAGS = [
  'air-fryer',
  'baking',
  'canning',
  'griddle',
  'grill',
  'make-ahead',
  'one-pan',
  'one-pot',
  'pressure-cooker',
  'sheet-pan',
  'sous-vide',
  'stir-fry',
];
const FAMILY_TAG_NAMES = {
  'aunt-dianne': 'Aunt Dianne',
  'auntie-claire': 'Auntie Claire',
  'auntie-jeanie': 'Auntie Jeanie',
  'aunt-mel': 'Aunt Mel',
  'mee-shell': 'Mee-Shell',
  mimi: 'Mimi',
};
const RECIPE_PATH_PATTERN = /^\.\/recipes\/[^/]+\.cook$/;
const RECIPE_FILES = 'recipes/*.cook';
const FOOTER_FOOD_RECIPE_FLOOR = 2;

// A title as words of single letters, so each letter can move on its own without a word ever breaking in two.
// A hyphen ends a word with no space after it, which lets a long compound still wrap at its hyphen.
// A hyphenated word is measured whole and then split, so the letters either side of its hyphen keep their kerning.
function splitTitleIntoWords(title, measureKerning) {
  const words = [];
  for (const spaced of title.split(/\s+/)) {
    const kerningByLetter = measureKerning(spaced);
    let letterIndex = 0;
    const pieces = spaced.split(/(?<=-)/);
    pieces.forEach((piece, index) => {
      const letters = [];
      for (const character of piece) {
        letters.push({ character, kerning: kerningByLetter[letterIndex] });
        letterIndex += 1;
      }
      words.push({ letters, hasSpaceAfter: index === pieces.length - 1 });
    });
  }
  return words;
}

function measureLongestWord(words) {
  return Math.max(...words.map(word => word.letters.length));
}

function listMostCountedFirst(countsByName) {
  return [...countsByName].sort(
    ([firstName, firstCount], [secondName, secondCount]) => secondCount - firstCount || firstName.localeCompare(secondName)
  );
}

// The tags that most often share a recipe with this one, most shared first.
function listRelatedTags(recipes, tag) {
  const sharedCounts = new Map();
  for (const item of recipes) {
    for (const otherTag of item.data.tags) {
      if (otherTag !== tag) sharedCounts.set(otherTag, (sharedCounts.get(otherTag) ?? 0) + 1);
    }
  }
  return listMostCountedFirst(sharedCounts)
    .slice(0, 3)
    .map(([name]) => name);
}

function sortByTitle(items) {
  return [...items].sort((first, second) => first.data.title.localeCompare(second.data.title));
}

function groupByCourse(recipes) {
  const recipesByCourse = new Map(COURSES.map(course => [course, []]));
  for (const item of recipes) {
    recipesByCourse.get(item.data.course).push(item);
  }

  const groups = [];
  for (const [course, courseRecipes] of recipesByCourse) {
    if (courseRecipes.length > 0) {
      groups.push({ course, heading: COURSE_HEADINGS[course], recipes: courseRecipes });
    }
  }
  return groups;
}

function listSeasonTags(tags) {
  return tags.filter(tag => SEASON_NAMES.includes(tag));
}

function isFamilyTag(tag) {
  return Object.hasOwn(FAMILY_TAG_NAMES, tag);
}

function labelTag(tag) {
  return isFamilyTag(tag) ? FAMILY_TAG_NAMES[tag] : tag;
}

function listFamilyTags(tags) {
  return tags.filter(isFamilyTag);
}

function listTagsOtherThanFamily(tags) {
  return tags.filter(tag => !isFamilyTag(tag));
}

function nameTagKind(tag) {
  if (isFamilyTag(tag)) return 'Family';
  if (SEASON_NAMES.includes(tag)) return 'Seasons';
  if (METHOD_TAGS.includes(tag)) return 'Methods';
  return 'Dishes';
}

function listTagNames(recipes) {
  const tagNames = new Set(recipes.flatMap(recipe => recipe.data.tags ?? []));
  return [...tagNames].sort();
}

function describeListing(name, recipes, listingUrl) {
  const onlyRecipe = recipes.length === 1 ? recipes[0] : null;
  return {
    name,
    count: recipes.length,
    url: onlyRecipe ? onlyRecipe.url : listingUrl,
    onlyRecipeTitle: onlyRecipe ? onlyRecipe.data.title : null,
  };
}

function listDiets(recipes) {
  const diets = [];
  for (const name of DIET_NAMES) {
    const dietRecipes = sortByTitle(recipes.filter(item => item.data.diets.includes(name)));
    if (dietRecipes.length === 0) continue;
    const veganCount = dietRecipes.filter(item => item.data.diets.includes('vegan')).length;
    diets.push({ name, label: labelDiet(name), url: `/diets/${name}/`, recipes: dietRecipes, veganCount });
  }
  return diets;
}

function groupTagsByKind(collections) {
  const tagsByKind = new Map([
    ['Diets', collections.diets.map(diet => describeListing(diet.name, diet.recipes, diet.url))],
    ['Dishes', []],
    ['Methods', []],
    ['Seasons', []],
    ['Family', []],
  ]);
  for (const name of collections.tagNames) {
    tagsByKind.get(nameTagKind(name)).push(describeListing(name, collections[name], `/tags/${name}/`));
  }
  // SEASON_NAMES is written in calendar order, so its positions put the seasons in that order too.
  tagsByKind.get('Seasons').sort((first, second) => SEASON_NAMES.indexOf(first.name) - SEASON_NAMES.indexOf(second.name));

  const groups = [];
  for (const [heading, tags] of tagsByKind) {
    if (tags.length > 0) groups.push({ heading, tags });
  }
  return groups;
}

function keepFoodsWithEnoughRecipes(foods, collections) {
  return foods.filter(food => {
    if (!food.tag) return true;
    const recipeCount = collections[food.tag]?.length ?? 0;
    return recipeCount >= FOOTER_FOOD_RECIPE_FLOOR;
  });
}

function findRecipeNamed(recipes, recipeName) {
  return recipes.find(item => item.fileSlug === recipeName);
}

function groupRecipesBySource(recipes, slugify) {
  const recipesByName = new Map();
  for (const item of recipes) {
    const name = item.data.source?.name;
    if (!name) continue;
    if (!recipesByName.has(name)) recipesByName.set(name, []);
    recipesByName.get(name).push(item);
  }
  const countsByName = new Map([...recipesByName].map(([name, sourceRecipes]) => [name, sourceRecipes.length]));
  return listMostCountedFirst(countsByName).map(([name]) => {
    const sourceRecipes = recipesByName.get(name);
    return { ...describeListing(name, sourceRecipes, `/sources/${slugify(name)}/`), recipes: sourceRecipes };
  });
}

function listRecipesThatUse(recipes, recipeName) {
  return recipes.filter(item => item.data.linkedRecipeNames.includes(recipeName));
}

export default async function (eleventyConfig) {
  const measureTitleKerning = await loadTitleKerning();

  eleventyConfig.setTemplateFormats(['njk', '11ty.js', 'cook']);
  eleventyConfig.ignores.add('test/**');
  eleventyConfig.addPassthroughCopy({ 'site/assets': 'assets' });
  // Some phones, crawlers and feed readers skip the page's icon links and ask the site root for these files instead.
  eleventyConfig.addPassthroughCopy({ 'site/assets/apple-touch-icon.png': 'apple-touch-icon.png' });
  eleventyConfig.addPassthroughCopy({ 'site/assets/favicon.ico': 'favicon.ico' });
  eleventyConfig.addPassthroughCopy({ 'node_modules/tiny-tells/dist/tiny-tells.min.js': 'assets/vendor/tiny-tells.min.js' });
  eleventyConfig.addPassthroughCopy({ 'node_modules/hue-hop/dist/hue-hop.js': 'assets/vendor/hue-hop.js' });
  // The dev server would otherwise patch an open page in place, which resets what the page's scripts have set without running them again.
  eleventyConfig.setServerOptions({ domDiff: false, port: 4186 });

  eleventyConfig.addExtension('cook', {
    // Cooklang reads the front matter; letting 11ty read it too gave two YAML readers that disagreed on dates.
    read: false,
    getData: inputPath => {
      if (!RECIPE_PATH_PATTERN.test(inputPath)) {
        throw new Error(`${inputPath}: recipes go directly in recipes/, not in another folder`);
      }
      return loadRecipe(inputPath);
    },
    compile: () => () => '',
  });

  eleventyConfig.addFilter('isoDuration', minutes => minutesToIsoDuration(minutes));
  eleventyConfig.addFilter('courseLabel', labelCourse);
  eleventyConfig.addFilter('dietLabel', labelDiet);
  eleventyConfig.addFilter('curlQuotes', text => curlQuotes(text));
  eleventyConfig.addFilter('typeset', text => typesetText(text));
  eleventyConfig.addFilter('keepLastWordsTogether', html => keepLastWordsTogether(html));
  eleventyConfig.addFilter('keepHyphenatedWordsWhole', html => keepHyphenatedWordsWhole(html));
  eleventyConfig.addFilter('showPlainLetters', html => showPlainLetters(html));
  eleventyConfig.addFilter('tightenTitleApostrophes', html => tightenTitleApostrophes(html));
  eleventyConfig.addFilter('sortByTitle', sortByTitle);
  eleventyConfig.addFilter('titleWords', title => splitTitleIntoWords(title, measureTitleKerning));
  eleventyConfig.addFilter('longestWordLength', measureLongestWord);
  eleventyConfig.addFilter('relatedTags', listRelatedTags);
  eleventyConfig.addFilter('groupByCourse', groupByCourse);
  eleventyConfig.addFilter('seasonTags', listSeasonTags);
  eleventyConfig.addFilter('familyTags', listFamilyTags);
  eleventyConfig.addFilter('tagsOtherThanFamily', listTagsOtherThanFamily);
  eleventyConfig.addFilter('tagLabel', labelTag);
  eleventyConfig.addFilter('groupTagsByKind', groupTagsByKind);
  eleventyConfig.addFilter('foodsWithEnoughRecipes', keepFoodsWithEnoughRecipes);
  eleventyConfig.addFilter('recipeNamed', findRecipeNamed);
  eleventyConfig.addFilter('recipesThatUse', listRecipesThatUse);
  const slugify = eleventyConfig.getFilter('slugify');
  eleventyConfig.addFilter('recipeSources', recipes => groupRecipesBySource(recipes, slugify));
  eleventyConfig.addFilter('withRecipeCount', withRecipeCount);
  eleventyConfig.addFilter('withoutRecipeCount', withoutRecipeCount);
  eleventyConfig.addFilter('dayName', nameDay);

  eleventyConfig.addCollection('recipes', collectionApi =>
    sortByTitle(collectionApi.getFilteredByGlob(RECIPE_FILES))
  );
  eleventyConfig.addCollection('feedEntries', collectionApi =>
    listFeedEntries(collectionApi.getFilteredByGlob(RECIPE_FILES))
  );
  eleventyConfig.addCollection('sources', collectionApi =>
    groupRecipesBySource(sortByTitle(collectionApi.getFilteredByGlob(RECIPE_FILES)), slugify).filter(source => source.count > 1)
  );
  eleventyConfig.addCollection('diets', collectionApi => listDiets(collectionApi.getFilteredByGlob(RECIPE_FILES)));
  eleventyConfig.addCollection('tagNames', collectionApi => listTagNames(collectionApi.getFilteredByGlob(RECIPE_FILES)));
  // A recipe tag with a collection's name would get the collection instead of its own page, so the validator refuses those names.
  for (const name of Object.keys(eleventyConfig.getCollections())) {
    if (!RESERVED_TAGS.includes(name)) throw new Error(`collection "${name}" needs adding to RESERVED_TAGS in lib/validate-recipe.js`);
  }

  // Each page's layout asks for its card's address, which is how the build learns which cards to draw once the pages are written.
  const shareCardsByFileName = new Map();
  eleventyConfig.addGlobalData('shareCardSize', { width: CARD_WIDTH, height: CARD_HEIGHT });
  eleventyConfig.addShortcode('shareCardAddress', function () {
    const card = describeShareCard(this.ctx);
    const fileName = nameShareCard(card);
    shareCardsByFileName.set(fileName, card);
    return `${site.url}/share/${fileName}`;
  });
  eleventyConfig.on('eleventy.before', () => shareCardsByFileName.clear());
  eleventyConfig.on('eleventy.after', async ({ directories, outputMode, results, runMode }) => {
    const isWritingFiles = outputMode === 'fs';
    if (isWritingFiles) {
      const pages = results.filter(result => result.outputPath?.endsWith('.html'));
      const iconsVersion = await writeIconBundle(pages, directories.output);
      const webAwesomeVersion = await writeWebAwesomeBundle(pages, directories.output);
      await stampAssetVersions(pages, { '/assets/icons.js': iconsVersion, '/assets/webawesome.js': webAwesomeVersion });
      await writeWebAwesomeStylesheet(directories.output);
      await writeShareCards(shareCardsByFileName, `${directories.output}share`);
    }
    // Only the published copy is minified; npm start serves the file as written, so the browser's inspector still shows the comments.
    const builtStylesheet = `${directories.output}assets/site.css`;
    if (isWritingFiles && runMode === 'build' && existsSync(builtStylesheet)) {
      const { code } = transform({ filename: 'site.css', code: await readFile(builtStylesheet), minify: true });
      await writeFile(builtStylesheet, code);
    }
  });

  return { dir: { includes: 'site/_includes', data: 'site/_data' } };
}
