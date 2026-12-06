import { existsSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { findIntendedUnit } from './quantity.js';
import { ICON_NAMES } from './icon-names.js';
import { DIET_NAMES, readWrittenDiets } from './diets.js';
import { EXTRA_AMOUNT_OPENING, joinListLines, splitNoteParts, splitNoteTitle } from './notes.js';

const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const TIMER_NAME_PATTERN = /^[a-z]+(-[a-z]+)?$/;
export const ALLOWED_KEYS = [
  'title',
  'description',
  'tags',
  'course',
  'author',
  'source',
  'adapted',
  'servings',
  'yield',
  'time',
  'prep time',
  'cook time',
  'cuisine',
  'diet',
  'difficulty',
  'image',
  'locale',
  'why',
  'icons',
  'added',
  'updates',
];
// Cooklang accepts these as other names for the same thing; one spelling keeps every page reading the same key.
const ALIASED_KEYS = {
  serves: 'servings',
  category: 'course',
  introduction: 'description',
  'time required': 'time',
  duration: 'time',
  images: 'image',
  picture: 'image',
  pictures: 'image',
};
export const RESERVED_TAGS = ['all', 'recipes', 'feedEntries', 'sources', 'tagNames', 'diets'];
export const COURSES = ['main', 'side', 'dessert', 'breakfast', 'drink', 'condiment'];
const COURSE_LABELS = { main: 'Main course', side: 'Side dish' };

export function labelCourse(course) {
  return COURSE_LABELS[course] ?? course.charAt(0).toUpperCase() + course.slice(1);
}

export const SEASON_NAMES = ['spring', 'early-summer', 'midsummer', 'late-summer', 'fall', 'winter'];
const WRONG_SEASON_WORDS = {
  summer: 'early-summer, midsummer or late-summer',
  autumn: 'fall',
  'mid-summer': 'midsummer',
  'early-fall': 'fall',
  'late-fall': 'fall',
};
const DIET_WORDS_USED_AS_TAGS = {
  vegetarian: 'vegetarian',
  vegan: 'vegan',
  veggie: 'vegetarian',
  meatless: 'vegetarian',
  'plant-based': 'vegan',
};
const ANY_TIME_WORDS = ['year-round', 'all-year', 'any-season'];
const TEXT_KEYS = ['title', 'description', 'author', 'course', 'cuisine', 'difficulty', 'locale'];
const TEXT_OR_LIST_KEYS = ['diet', 'image', 'why'];
const SOURCE_TEXT_KEYS = ['name', 'url', 'author', 'book'];
const GLYPH_FRACTIONS = {
  '½': '1/2',
  '⅓': '1/3',
  '⅔': '2/3',
  '¼': '1/4',
  '¾': '3/4',
  '⅕': '1/5',
  '⅖': '2/5',
  '⅗': '3/5',
  '⅘': '4/5',
  '⅙': '1/6',
  '⅚': '5/6',
  '⅛': '1/8',
  '⅜': '3/8',
  '⅝': '5/8',
  '⅞': '7/8',
};
const LINKED_RECIPE_MARK = /@[?&+-]*(\.{1,2}\/[\w/-]+)(.?)/g;
const GLYPH_IN_MARK = new RegExp(`\\{[^}]*?([${Object.keys(GLYPH_FRACTIONS).join('')}])[^}]*\\}`, 'u');

export function splitReport(report) {
  const plainText = report
    .replace(/<[^>]+>/g, '')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
  const errors = [];
  const warnings = [];
  let currentList = null;
  let currentLines = [];

  function finishEntry() {
    if (currentList) currentList.push(currentLines.join('\n').trim());
  }

  for (const line of plainText.split('\n')) {
    if (line.startsWith('Error:') || line.startsWith('Warning:')) {
      finishEntry();
      currentList = line.startsWith('Error:') ? errors : warnings;
      currentLines = [line];
    } else {
      currentLines.push(line);
    }
  }
  finishEntry();

  return { errors, warnings };
}

export function isBlank(value) {
  return value === undefined || value === null || String(value).trim() === '';
}

function findMarkUnit(item, recipe) {
  if (item.type === 'ingredient') return recipe.ingredients[item.index].quantity?.unit;
  if (item.type === 'cookware') return recipe.cookware[item.index].quantity?.unit;
  if (item.type === 'timer') return recipe.timers[item.index].quantity?.unit;
  return null;
}

function findTimeProblems(metadata, recipe) {
  const hasTotalTime = metadata.has('time');
  const hasPartTimes = metadata.has('prep time') || metadata.has('cook time');
  if (hasTotalTime && hasPartTimes) return ['use time, or prep time and cook time, not both'];

  const problems = [];
  if (hasTotalTime && typeof recipe.time !== 'number') {
    problems.push(`time "${metadata.get('time')}" isn't a time the parser understands (try 1h30m)`);
  }
  for (const [key, field] of [
    ['prep time', 'prep_time'],
    ['cook time', 'cook_time'],
  ]) {
    if (metadata.has(key) && typeof recipe.time?.[field] !== 'number') {
      problems.push(`${key} "${metadata.get(key)}" isn't a time the parser understands (try 45m)`);
    }
  }
  return problems;
}

function isRealDate(text) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  if (month < 1 || month > 12) return false;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day >= 1 && day <= daysInMonth;
}

function isRealDayNotInFuture(text) {
  const today = new Date().toISOString().slice(0, 10);
  return isRealDate(text) && text <= today;
}

function findAddedProblems(metadata) {
  if (!metadata.has('added')) return ['missing added'];

  const added = String(metadata.get('added'));
  if (!isRealDayNotInFuture(added)) {
    return [`added "${added}" must be the day the recipe was added, written YYYY-MM-DD`];
  }
  return [];
}

function isUpdateShaped(update) {
  if (typeof update !== 'object' || update === null || Array.isArray(update)) return false;
  return Object.keys(update).every(key => key === 'date' || key === 'note');
}

function findUpdateProblems(metadata) {
  if (!metadata.has('updates')) return [];

  const updates = metadata.get('updates');
  if (!Array.isArray(updates) || !updates.every(isUpdateShaped)) return ['updates must be a list of { date, note }'];

  const added = String(metadata.get('added'));
  const problems = [];
  const seenDates = new Set();
  for (const { date, note } of updates) {
    const day = String(date);
    if (!isRealDayNotInFuture(day) || day <= added) {
      problems.push(`update "${day}" must be a day after added, written YYYY-MM-DD`);
    }
    if (typeof note !== 'string' || isBlank(note)) problems.push(`update on ${day} needs a note`);
    if (seenDates.has(day)) problems.push(`two updates on ${day}`);
    seenDates.add(day);
  }
  return problems;
}

function findIconProblems(metadata) {
  if (!metadata.has('icons')) return ['missing icons'];

  const icons = metadata.get('icons');
  if (!Array.isArray(icons) || icons.length !== 3) return ['icons must list exactly three names'];

  const problems = [];
  const seenNames = new Set();
  for (const name of icons) {
    if (!ICON_NAMES.includes(name)) problems.push(`icon "${name}" isn't in lib/icon-names.js`);
    if (seenNames.has(name)) problems.push(`icon "${name}" is listed twice`);
    seenNames.add(name);
  }
  return problems;
}

function listSteps(recipe) {
  const steps = [];
  for (const section of recipe.sections) {
    for (const content of section.content) {
      if (content.type === 'step') steps.push(content.value);
    }
  }
  return steps;
}

function findRepeatsWithoutReference(recipe, steps) {
  const problems = [];
  const seenIngredients = new Set();
  const seenCookware = new Set();

  for (const step of steps) {
    for (const item of step.items) {
      if (item.type !== 'ingredient' && item.type !== 'cookware') continue;

      const isIngredient = item.type === 'ingredient';
      const component = isIngredient ? recipe.ingredients[item.index] : recipe.cookware[item.index];
      const relation = isIngredient ? component.relation.relation : component.relation;
      if (relation.type !== 'definition') continue;

      const seenNames = isIngredient ? seenIngredients : seenCookware;
      const nameKey = component.name.toLowerCase();
      if (seenNames.has(nameKey)) {
        const mark = isIngredient ? `@&${component.name}{...}` : `#&${component.name}{}`;
        problems.push(
          `"${component.name}" in step ${step.number} is mentioned again: write ${mark} so the list adds it up`
        );
      }
      seenNames.add(nameKey);
    }
  }

  return problems;
}

export function findLinkedRecipePath(inputPath, linkedName) {
  return join(dirname(inputPath), `${linkedName}.cook`);
}

function findLinkedRecipesWithoutBraces(source) {
  const problems = [];
  for (const [, writtenPath, nextCharacter] of source.matchAll(LINKED_RECIPE_MARK)) {
    const hasBracesOrAlias = nextCharacter === '{' || nextCharacter === '|';
    if (!hasBracesOrAlias) {
      problems.push(`linked recipe "${writtenPath}" needs {} after it: write @${writtenPath}{}`);
    }
  }
  return problems;
}

function findLinkedRecipeProblems(inputPath, recipe) {
  const problems = [];
  const ownName = basename(inputPath, '.cook');
  const checkedNames = new Set();

  for (const ingredient of recipe.ingredients) {
    if (!ingredient.reference) continue;

    const { name, components } = ingredient.reference;
    const writtenPath = [...components, name].join('/');
    if (checkedNames.has(writtenPath)) continue;
    checkedNames.add(writtenPath);

    const isNextToThisFile = components.length === 1 && components[0] === '.';
    if (!isNextToThisFile) {
      problems.push(`linked recipe "${writtenPath}" must be written @./${name}{} (recipes all sit in one folder)`);
    } else if (name === ownName) {
      problems.push(`linked recipe "${name}" is this recipe: a recipe can't link to itself`);
    } else if (!existsSync(findLinkedRecipePath(inputPath, name))) {
      problems.push(`linked recipe "${name}" doesn't exist: there is no ${name}.cook`);
    }
  }

  return problems;
}

function findExtraAmountWordingProblems(recipe) {
  const problems = [];
  for (const ingredient of recipe.ingredients) {
    for (const part of splitNoteParts(ingredient.note)) {
      const isNearMiss = /\bmore\b/i.test(part) && !EXTRA_AMOUNT_OPENING.test(part);
      if (isNearMiss) problems.push(`note on "${ingredient.name}" says "${part}": start it "plus more" or "or more"`);
    }
  }
  return problems;
}

// Notes before the first step are Before You Start, not step notes.
function listStepNotes(recipe) {
  const notes = [];
  recipe.sections.forEach((section, sectionIndex) => {
    let isBeforeFirstStep = sectionIndex === 0;
    for (const content of joinListLines(section.content)) {
      if (content.type !== 'text') {
        isBeforeFirstStep = false;
        continue;
      }
      if (!isBeforeFirstStep) notes.push(content.value);
    }
  });
  return notes;
}

// Every step note folds to its title, so it needs a title to show and a body to unfold.
function findNoteProblems(stepNotes) {
  const problems = [];
  for (const note of stepNotes) {
    const split = splitNoteTitle(note);
    if (split === null || split.rest === '') {
      problems.push(`note "${note}" needs a title and a body: > **Title** — …`);
    }
  }
  return problems;
}

function hasWhatsChangedNote(stepNotes) {
  return stepNotes.some(note => splitNoteTitle(note)?.title === "What's Changed");
}

function hasBrokenFrontMatter(parserWarnings) {
  return parserWarnings.some(warning => warning.includes('Invalid YAML frontmatter'));
}

export function findRecipeProblems({ inputPath, source, metadata, parserErrors, parserWarnings, recipe, yieldQuantities }) {
  const problems = [];
  const steps = listSteps(recipe);

  if (!SLUG_PATTERN.test(basename(inputPath, '.cook'))) {
    problems.push('file name must be lowercase words joined by hyphens (it becomes the permanent URL)');
  }

  for (const error of parserErrors) {
    problems.push(`parser error: ${error}`);
  }

  // The parser drops the whole front matter when its YAML breaks, so every required key would report missing at once.
  const isFrontMatterBroken = hasBrokenFrontMatter(parserWarnings);
  if (isFrontMatterBroken) {
    problems.push("front matter didn't parse: look for a colon followed by a space in a value");
  } else {
    if (isBlank(metadata.get('title'))) problems.push('missing title');
    if (isBlank(metadata.get('description'))) problems.push('missing description');
    if (isBlank(metadata.get('course'))) problems.push('missing course');
  }

  for (const key of metadata.keys()) {
    if (ALIASED_KEYS[key])
      problems.push(
        `write ${ALIASED_KEYS[key]}, not ${key} (Cooklang reads both; this site reads ${ALIASED_KEYS[key]})`
      );
    else if (!ALLOWED_KEYS.includes(key)) problems.push(`unknown front matter key "${key}"`);
  }

  for (const key of TEXT_KEYS) {
    if (metadata.has(key) && typeof metadata.get(key) !== 'string') problems.push(`${key} must be text`);
  }

  for (const key of TEXT_OR_LIST_KEYS) {
    if (!metadata.has(key)) continue;
    const values = [metadata.get(key)].flat();
    if (!values.every(value => typeof value === 'string')) problems.push(`${key} must be text or a list of text`);
  }

  const writtenDiets = readWrittenDiets(metadata).filter(diet => typeof diet === 'string');
  for (const diet of writtenDiets) {
    if (!DIET_NAMES.includes(diet)) problems.push(`diet "${diet}" must be vegetarian or vegan`);
  }
  if (writtenDiets.includes('vegetarian') && writtenDiets.includes('vegan')) {
    problems.push('diet lists vegetarian and vegan: write diet: vegan (vegan already counts as vegetarian)');
  }

  const course = metadata.get('course');
  if (typeof course === 'string' && !isBlank(course) && !COURSES.includes(course)) {
    problems.push(`course "${course}" must be one of ${COURSES.join(', ')}`);
  }

  const difficulty = metadata.get('difficulty');
  if (typeof difficulty === 'string' && difficulty !== 'easy') {
    problems.push(`difficulty "${difficulty}" must be easy, or left off`);
  }

  if (metadata.has('adapted') && typeof metadata.get('adapted') !== 'boolean') {
    problems.push('adapted must be true or false');
  }

  const stepNotes = listStepNotes(recipe);
  if (metadata.get('adapted') === true && !hasWhatsChangedNote(stepNotes)) {
    problems.push("adapted needs a What's Changed note: > **What's Changed** — …");
  }

  problems.push(...findTimeProblems(metadata, recipe));
  problems.push(...findNoteProblems(stepNotes));
  problems.push(...findExtraAmountWordingProblems(recipe));
  if (!isFrontMatterBroken) {
    problems.push(...findIconProblems(metadata));
    problems.push(...findAddedProblems(metadata));
    problems.push(...findUpdateProblems(metadata));
  }

  if (metadata.has('yield') && !yieldQuantities) {
    problems.push(`yield "${metadata.get('yield')}" must be an amount and unit, like 24%bars`);
  }

  if (metadata.has('source')) {
    const recipeSource = metadata.get('source');
    const isMap = typeof recipeSource === 'object' && recipeSource !== null;
    const sourceName = isMap ? recipeSource.name : recipeSource;
    if (isBlank(sourceName)) {
      problems.push('source must have a name (source: { name: ..., url: ... })');
    } else if (isMap) {
      for (const key of SOURCE_TEXT_KEYS) {
        if (key in recipeSource && typeof recipeSource[key] !== 'string') problems.push(`source ${key} must be text`);
      }
    }
  }

  if (metadata.has('tags')) {
    const tags = metadata.get('tags');
    for (const tag of Array.isArray(tags) ? tags : [tags]) {
      if (!SLUG_PATTERN.test(String(tag))) problems.push(`tag "${tag}" must be lowercase words joined by hyphens`);
      if (RESERVED_TAGS.includes(String(tag))) problems.push(`tag "${tag}" is reserved by the site; pick another`);
      if (Object.hasOwn(WRONG_SEASON_WORDS, tag)) {
        problems.push(`tag "${tag}" isn't a season here: write ${WRONG_SEASON_WORDS[tag]}`);
      }
      if (Object.hasOwn(DIET_WORDS_USED_AS_TAGS, tag)) {
        problems.push(`tag "${tag}" is a diet, not a tag: write diet: ${DIET_WORDS_USED_AS_TAGS[tag]}`);
      }
      if (ANY_TIME_WORDS.includes(tag)) {
        problems.push(`tag "${tag}" isn't a season here: leave the season off (no season tag means any time)`);
      }
    }
  }

  const glyphMatch = source.match(GLYPH_IN_MARK);
  if (glyphMatch) {
    const glyph = glyphMatch[1];
    problems.push(`write ${GLYPH_FRACTIONS[glyph]}, not ${glyph} (the parser can't add up glyph fractions)`);
  }

  for (const step of steps) {
    for (const item of step.items) {
      if (item.type === 'timer') {
        const timerName = recipe.timers[item.index].name;
        if (isBlank(timerName)) {
          problems.push(`timer in step ${step.number} has no name (write ~bake{20%minutes})`);
        } else if (!TIMER_NAME_PATTERN.test(timerName)) {
          problems.push(`timer "${timerName}" in step ${step.number} must be one lowercase word, like bake or pressure-cook`);
        }
      }
      const unit = findMarkUnit(item, recipe);
      const intendedUnit = unit ? findIntendedUnit(unit) : null;
      if (intendedUnit) {
        problems.push(`unit "${unit}" in step ${step.number} isn't one Cooklang knows: write ${intendedUnit}`);
      }
    }
  }

  problems.push(...findRepeatsWithoutReference(recipe, steps));
  problems.push(...findLinkedRecipesWithoutBraces(source));
  problems.push(...findLinkedRecipeProblems(inputPath, recipe));

  if (steps.length === 0) problems.push('no steps');
  if (recipe.ingredients.length === 0) problems.push('no ingredients');

  return problems;
}
