import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import {
  CooklangParser,
  cookware_display_name,
  cookware_should_be_listed,
  grouped_quantity_is_empty,
  ingredient_display_name,
  ingredient_is_optional,
  ingredient_should_be_listed,
} from '@cooklang/cooklang';
import { formatDuration, formatGroupedQuantity, formatListedQuantity, formatQuantity, formatTotal, isSingleCount, timerMinutes } from './quantity.js';
import { EXTRA_AMOUNT_OPENING, joinListLines, splitNoteParts, splitNoteTitle } from './notes.js';
import { singularizeName } from './singular.js';
import { typesetHtml } from './typeset.js';
import { buildRecipeJsonLd, findTotalMinutes, serializeForScript } from './json-ld.js';
import { findLinkedRecipePath, findRecipeProblems, splitReport } from './validate-recipe.js';
import { findLinkedDietProblems, listDietsCountedFor, readWrittenDiets } from './diets.js';

// markdown-it ships inside 11ty; borrowing its copy keeps the project at two dependencies.
const markdownIt = createRequire(import.meta.resolve('@11ty/eleventy'))('markdown-it');
const markdown = markdownIt();

const INLINE_QUANTITIES_EXTENSION = 1 << 7;
const parser = new CooklangParser();
// Inline quantities rewrite "350°F (175°C)." in step text, dropping the degree sign and the full stop.
parser.extensions = parser.extensions & ~INLINE_QUANTITIES_EXTENSION;

function nameIngredient(ingredient, linkedTitles) {
  const linkedTitle = ingredient.reference ? linkedTitles.get(ingredient.reference.name) : null;
  if (linkedTitle && !ingredient.alias) return linkedTitle;
  return ingredient_display_name(ingredient);
}

function buildIngredientLine({ ingredient, amount, note, linkedTitles, isSingle = false }) {
  const fullName = nameIngredient(ingredient, linkedTitles);
  const name = isSingle && !ingredient.reference ? singularizeName(fullName) : fullName;
  const isOptional = ingredient_is_optional(ingredient);
  const details = [];
  if (isOptional) details.push('(optional)');
  if (note) details.push(`(${note})`);
  const text = [amount, name, ...details].filter(Boolean).join(' ');
  return { amount, name, note, isOptional, text, linkedRecipeName: ingredient.reference?.name ?? null };
}

function nameSection(section) {
  return section.name || 'Directions';
}

function buildStepId(sectionIndex, stepNumber) {
  return `step-${sectionIndex + 1}-${stepNumber}`;
}

function listSteps(recipe) {
  const steps = [];
  recipe.sections.forEach((section, sectionIndex) => {
    for (const content of section.content) {
      if (content.type === 'step') steps.push({ step: content.value, section, sectionIndex });
    }
  });
  return steps;
}

// Where each ingredient mention and each piece of cookware first appears, so a repeat can say "from step 3".
function findLocations(recipe) {
  const ingredientLocations = new Map();
  const cookwareFirstUses = new Map();
  for (const { step, section, sectionIndex } of listSteps(recipe)) {
    const location = { sectionIndex, sectionName: nameSection(section), stepNumber: step.number };
    for (const item of step.items) {
      if (item.type === 'ingredient') ingredientLocations.set(item.index, location);
      if (item.type !== 'cookware') continue;
      const cookwareName = cookware_display_name(recipe.cookware[item.index]);
      if (!cookwareFirstUses.has(cookwareName)) cookwareFirstUses.set(cookwareName, location);
    }
  }
  return { ingredientLocations, cookwareFirstUses };
}

function describeRepeatSource(ingredient, sectionIndex, ingredientLocations) {
  const isRepeat = ingredient.relation.relation.type === 'reference';
  if (!isRepeat || ingredient.quantity) return null;
  const firstUse = ingredientLocations.get(ingredient.relation.relation.references_to);
  const isSameSection = firstUse.sectionIndex === sectionIndex;
  const place = isSameSection ? `step ${firstUse.stepNumber}` : `${firstUse.sectionName}, step ${firstUse.stepNumber}`;
  return { label: `from ${place}`, stepId: buildStepId(firstUse.sectionIndex, firstUse.stepNumber) };
}

// "plus more to taste" is extra beyond the measured amount. When a later mention with no amount uses it, that step is where it belongs.
function splitOffExtraAmount(note) {
  const parts = splitNoteParts(note);
  const extraPart = parts.find(part => EXTRA_AMOUNT_OPENING.test(part));
  if (!extraPart) return { noteWithoutExtra: note ?? null, extra: null };
  const otherParts = parts.filter(part => part !== extraPart);
  return {
    noteWithoutExtra: otherParts.join(', ') || null,
    extra: extraPart.replace(EXTRA_AMOUNT_OPENING, ''),
  };
}

function isUnmeasuredRepeat(ingredient) {
  return ingredient.relation.relation.type === 'reference' && !ingredient.quantity;
}

function hasUnmeasuredRepeat(ingredient, recipe) {
  const repeats = ingredient.relation.relation.referenced_from ?? [];
  return repeats.some(index => isUnmeasuredRepeat(recipe.ingredients[index]));
}

function findNoteForStep(ingredient, recipe) {
  if (isUnmeasuredRepeat(ingredient)) {
    const firstMention = recipe.ingredients[ingredient.relation.relation.references_to];
    return splitOffExtraAmount(firstMention.note).extra;
  }
  if (hasUnmeasuredRepeat(ingredient, recipe)) return splitOffExtraAmount(ingredient.note).noteWithoutExtra;
  return ingredient.note;
}

function describeMention(ingredient, sectionIndex, recipe, linkedTitles, ingredientLocations) {
  const amount = ingredient.quantity ? formatQuantity(ingredient.quantity) : null;
  const note = findNoteForStep(ingredient, recipe);
  const isSingle = Boolean(ingredient.quantity) && isSingleCount([ingredient.quantity]);
  const line = buildIngredientLine({ ingredient, amount, note, linkedTitles, isSingle });
  line.repeatSource = note ? null : describeRepeatSource(ingredient, sectionIndex, ingredientLocations);
  return line;
}

function listMeasuredMentions(ingredient, recipe) {
  const firstIndex = recipe.ingredients.indexOf(ingredient);
  const indexes = [firstIndex, ...ingredient.relation.relation.referenced_from];
  return indexes.map(index => ({ index, mention: recipe.ingredients[index] })).filter(({ mention }) => mention.quantity);
}

// Beside a total, a part of the note that is itself an amount ("1 cup") describes one use, not the sum, so it is left out.
function trimNoteForTotal(note) {
  const partsThatAreNotAmounts = splitNoteParts(note).filter(part => !/^\d/.test(part));
  if (partsThatAreNotAmounts.length === 0) return null;
  return partsThatAreNotAmounts.join(', ');
}

function totalQuantities(quantities) {
  if (quantities.length === 0) return null;
  if (quantities.length === 1) return formatListedQuantity(quantities[0]);
  return formatTotal(quantities);
}

function totalMentions(measuredMentions) {
  if (measuredMentions.length <= 1) return measuredMentions[0] ? formatQuantity(measuredMentions[0].mention.quantity) : null;
  return formatTotal(measuredMentions.map(({ mention }) => mention.quantity));
}

function groupBySection(measuredMentions, ingredientLocations) {
  const groups = new Map();
  for (const measured of measuredMentions) {
    const { sectionIndex } = ingredientLocations.get(measured.index);
    if (!groups.has(sectionIndex)) groups.set(sectionIndex, []);
    groups.get(sectionIndex).push(measured);
  }
  return groups;
}

function describeIngredientLine({ ingredient, firstIndex, amount, note, isSingle, linkedTitles, ingredientLocations }) {
  const line = buildIngredientLine({ ingredient, amount, note, linkedTitles, isSingle });
  line.firstIndex = firstIndex;
  const firstUse = ingredientLocations.get(firstIndex);
  line.firstUseStepId = buildStepId(firstUse.sectionIndex, firstUse.stepNumber);
  line.firstUseSectionIndex = firstUse.sectionIndex;
  return line;
}

function noteForMentions(ingredient, measuredMentions) {
  const isMeasuredInOnePlace = measuredMentions.length <= 1;
  return isMeasuredInOnePlace ? ingredient.note : trimNoteForTotal(ingredient.note);
}

// One line for the whole recipe, with every mention added up. This is the list search engines get.
function describeIngredientTotal(ingredient, recipe, linkedTitles, ingredientLocations) {
  const measuredMentions = listMeasuredMentions(ingredient, recipe);
  return describeIngredientLine({
    ingredient,
    firstIndex: recipe.ingredients.indexOf(ingredient),
    amount: totalMentions(measuredMentions),
    note: noteForMentions(ingredient, measuredMentions),
    linkedTitles,
    ingredientLocations,
  });
}

// The page's list. An ingredient measured in two sections gets a line in each, with that section's amount.
function describeListedIngredient(ingredient, recipe, linkedTitles, ingredientLocations) {
  const measuredMentions = listMeasuredMentions(ingredient, recipe);
  const sectionGroups = groupBySection(measuredMentions, ingredientLocations);
  if (sectionGroups.size <= 1) return [describeIngredientTotal(ingredient, recipe, linkedTitles, ingredientLocations)];

  const firstIndex = recipe.ingredients.indexOf(ingredient);
  const groups = [...sectionGroups.values()].map(mentions => ({ firstIndex: mentions[0].index, mentions }));
  // A first mention with no amount ("salt, to taste") still belongs on its own section's list.
  const firstSectionIndex = ingredientLocations.get(firstIndex).sectionIndex;
  if (!sectionGroups.has(firstSectionIndex)) groups.unshift({ firstIndex, mentions: [] });

  // The shopper still needs the whole amount, so the first line says it. Amounts that don't add up ("1 tsp, 200 g") are left off.
  const recipeTotal = formatTotal(measuredMentions.map(({ mention }) => mention.quantity));
  const total = recipeTotal.includes(', ') ? null : recipeTotal;

  return groups.map((group, groupIndex) => {
    const quantities = group.mentions.map(({ mention }) => mention.quantity);
    // The note was written on the first mention, so only the first line carries it.
    const isFirstLine = groupIndex === 0;
    const note = isFirstLine ? noteForMentions(ingredient, group.mentions) : null;
    const line = describeIngredientLine({
      ingredient,
      firstIndex: group.firstIndex,
      amount: totalQuantities(quantities),
      note,
      isSingle: isSingleCount(quantities),
      linkedTitles,
      ingredientLocations,
    });
    // The page sets the total apart from the note, so it travels on its own.
    line.total = isFirstLine ? total : null;
    return line;
  });
}

function describeCookware(cookware, groupedQuantity, cookwareFirstUses) {
  const name = cookware_display_name(cookware);
  const amount = grouped_quantity_is_empty(groupedQuantity) ? null : formatGroupedQuantity(groupedQuantity);
  const note = cookware.note ?? null;
  const words = [];
  if (amount) words.push(amount);
  words.push(name);
  if (note) words.push(`(${note})`);

  const location = cookwareFirstUses.get(name);
  const isFirstSection = location.sectionIndex === 0;
  const place = isFirstSection ? `step ${location.stepNumber}` : `${location.sectionName}, step ${location.stepNumber}`;
  const firstUse = { label: place, stepId: buildStepId(location.sectionIndex, location.stepNumber) };
  return { name, amount, note, text: words.join(' '), firstUse };
}

// Timers the cook walks away from. A step with one too short to count down still gets a wait marker in Cook.
const HANDS_OFF_TIMER_NAMES = new Set(['bake', 'roast', 'rest', 'chill', 'cool', 'soak', 'thaw', 'set', 'pressure-cook', 'sous-vide']);

function findBands(timers, stepId) {
  const countableTimers = timers.filter(timer => timer.lowMinutes >= 1);
  if (countableTimers.length) {
    return countableTimers.map((timer, index) => ({ ...describeBand(timer), id: `${stepId}-t${index + 1}`, isCountable: true }));
  }

  let longestHandsOff = null;
  for (const timer of timers) {
    if (!HANDS_OFF_TIMER_NAMES.has(timer.name)) continue;
    if (!longestHandsOff || timer.highMinutes > longestHandsOff.highMinutes) longestHandsOff = timer;
  }
  if (!longestHandsOff) return [];
  return [{ ...describeBand(longestHandsOff), id: `${stepId}-t1`, isCountable: false }];
}

function describeBand(timer) {
  const { label, lowMinutes, highMinutes } = timer;
  return { name: timer.name || 'timer', label, lowMinutes, highMinutes };
}

function shapeStep(step, sectionIndex, recipe, linkedTitles, ingredientLocations) {
  const parts = [];
  const ingredients = [];
  const timers = [];
  for (const item of step.items) {
    if (item.type === 'text') parts.push({ type: 'text', value: item.value });
    if (item.type === 'ingredient') {
      const ingredient = recipe.ingredients[item.index];
      parts.push({ type: 'ingredient', value: nameIngredient(ingredient, linkedTitles) });
      ingredients.push(describeMention(ingredient, sectionIndex, recipe, linkedTitles, ingredientLocations));
    }
    if (item.type === 'cookware') {
      parts.push({ type: 'cookware', value: cookware_display_name(recipe.cookware[item.index]) });
    }
    if (item.type === 'timer') {
      const timer = recipe.timers[item.index];
      if (timer.quantity) {
        const time = formatQuantity(timer.quantity);
        parts.push({ type: 'timer', value: time });
        const minutes = timerMinutes(timer.quantity);
        if (minutes) timers.push({ name: timer.name, label: abbreviateTimeUnits(time), lowMinutes: minutes.min, highMinutes: minutes.max });
      }
    }
  }
  const text = parts.map(part => part.value).join('');
  const id = buildStepId(sectionIndex, step.number);
  return { number: step.number, id, text, parts, ingredients, bands: findBands(timers, id) };
}

const HTML_ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };

function renderNoteAsPlainText(markdownSource) {
  return markdown
    .render(markdownSource)
    .replace(/<[^>]*>/g, '')
    .replace(/&(?:amp|lt|gt|quot|#39);/g, entity => HTML_ENTITIES[entity])
    .replace(/\s+/g, ' ')
    .trim();
}

function shapeSection(section, sectionIndex, recipe, linkedTitles, ingredientLocations) {
  const blocks = [];
  for (const content of joinListLines(section.content)) {
    const previousBlock = blocks.at(-1);
    if (content.type === 'text') {
      blocks.push({ type: 'note', markdown: content.value });
      continue;
    }
    const step = shapeStep(content.value, sectionIndex, recipe, linkedTitles, ingredientLocations);
    if (previousBlock?.type === 'steps') {
      previousBlock.steps.push(step);
    } else {
      blocks.push({ type: 'steps', steps: [step] });
    }
  }
  for (const block of blocks) {
    if (block.type !== 'note') continue;
    block.html = typesetHtml(markdown.render(block.markdown));
    block.text = renderNoteAsPlainText(block.markdown);
    // A Before You Start note may have no title. It renders whole from block.html.
    const split = splitNoteTitle(block.markdown);
    if (split === null) continue;
    block.titleHtml = typesetHtml(markdown.renderInline(split.title));
    block.bodyHtml = typesetHtml(markdown.render(split.rest));
  }
  return { name: section.name, title: nameSection(section), blocks: attachNotesToSteps(blocks) };
}

// A plain note right after a step belongs to that step, so it renders inside it (beside the step's
// ingredients in Cook mode) and the steps on either side stay one list.
function attachNotesToSteps(blocks) {
  const attached = [];
  for (const block of blocks) {
    const previousBlock = attached.at(-1);
    if (block.type === 'note' && previousBlock?.type === 'steps') {
      const step = previousBlock.steps.at(-1);
      step.notes = [...(step.notes ?? []), { titleHtml: block.titleHtml, bodyHtml: block.bodyHtml, text: block.text }];
      continue;
    }
    if (block.type === 'steps' && previousBlock?.type === 'steps') {
      previousBlock.steps.push(...block.steps);
      continue;
    }
    attached.push(block);
  }
  return attached;
}

// Plain notes before the first step are prep (what you need, how to scale it), so they leave the method for the planning column.
function takeLeadNotes(firstSection) {
  if (!firstSection) return [];
  const leadNotes = [];
  while (firstSection.blocks[0]?.type === 'note') {
    leadNotes.push(firstSection.blocks.shift().html);
  }
  return leadNotes;
}

// The timing list and the facts are narrow, so they use short units: "24 hr 33 min", "5–10 sec".
export function abbreviateTimeUnits(text) {
  return text.replace(/\bhours?\b/g, 'hr').replace(/\bminutes?\b/g, 'min').replace(/\bseconds?\b/g, 'sec');
}

// Totals are for planning, so they round: to the minute under 10 min, 5 min under an hour, 15 min under a day, the hour past that.
function roundForPlanning(minutes, round = Math.round) {
  const step = minutes < 10 ? 1 : minutes < 60 ? 5 : minutes < 24 * 60 ? 15 : 60;
  return Math.max(1, round(minutes / step) * step);
}

// A range whose ends sit within 10% of each other reads as one "about" figure.
export function formatTimeSummary(minMinutes, maxMinutes) {
  const isNarrow = maxMinutes - minMinutes <= maxMinutes * 0.1;
  if (isNarrow) {
    const rounded = roundForPlanning((minMinutes + maxMinutes) / 2);
    const isExact = minMinutes === maxMinutes && rounded === minMinutes;
    return abbreviateTimeUnits(`${isExact ? '' : 'about '}${formatDuration(rounded)}`);
  }
  // Day-long range ends round down: rounding up an hour reads as a different recipe from its "24–36 hr" step.
  const roundEnd = minutes => roundForPlanning(minutes, minutes >= 24 * 60 ? Math.floor : Math.round);
  const low = roundEnd(minMinutes);
  const high = roundEnd(maxMinutes);
  if (low === high) return abbreviateTimeUnits(`about ${formatDuration(low)}`);
  if (high < 60) return `${low}–${high} min`;
  if (low % 60 === 0 && high % 60 === 0) return `${low / 60}–${high / 60} hr`;
  return abbreviateTimeUnits(`${formatDuration(low)} – ${formatDuration(high)}`);
}

// A recipe states one time, but its timers can be ranges ("chill 8–16 hours"). When the stated time covers the
// shortest run of the timers and not the longest, it is the low end: the hands-on time it implies is added to
// the longest run to get the high end, so the header never promises less than the Timing block adds up to.
// A stated time under even the shortest run leaves a wait out on purpose; that is the recipe's to fix.
export function widenTimeForTimers(statedMinutes, timerTotal) {
  if (statedMinutes === null) return null;
  const stated = { min: statedMinutes, max: statedMinutes };
  if (!timerTotal || statedMinutes >= timerTotal.max || statedMinutes < timerTotal.min) return stated;
  const handsOnMinutes = statedMinutes - timerTotal.min;
  return { min: statedMinutes, max: timerTotal.max + handsOnMinutes };
}

function sumMinutes(rows) {
  return {
    min: rows.reduce((sum, row) => sum + row.min, 0),
    max: rows.reduce((sum, row) => sum + row.max, 0),
  };
}

// Every timed step, grouped by section.
function readTiming(recipe) {
  const rows = [];
  for (const { step, section, sectionIndex } of listSteps(recipe)) {
    for (const item of step.items) {
      if (item.type !== 'timer') continue;
      const timer = recipe.timers[item.index];
      const minutes = timer.quantity ? timerMinutes(timer.quantity) : null;
      if (!minutes) continue;
      rows.push({ sectionIndex, sectionName: section.name, stepNumber: step.number, stepId: buildStepId(sectionIndex, step.number), name: timer.name, label: abbreviateTimeUnits(formatQuantity(timer.quantity)), ...minutes });
    }
  }
  if (rows.length === 0) return null;

  const sections = [];
  for (const row of rows) {
    if (sections.at(-1)?.sectionIndex !== row.sectionIndex) {
      sections.push({ sectionIndex: row.sectionIndex, name: row.sectionName, rows: [] });
    }
    sections.at(-1).rows.push(row);
  }
  for (const group of sections) {
    const subtotal = sumMinutes(group.rows);
    group.totalLabel = formatTimeSummary(subtotal.min, subtotal.max);
  }
  const total = sumMinutes(rows);
  return { totalLabel: formatTimeSummary(total.min, total.max), total, rows, sections, isGrouped: sections.length > 1 };
}

function parseRecipe(inputPath, source) {
  try {
    return parser.parse(source);
  } catch (error) {
    throw new Error(
      `${inputPath}: parser error: ${error.message} (the parser crashed; look for a mark with no amount, like ~rest or @{1%cup})`
    );
  }
}

function readLinkedRecipes(inputPath, recipe) {
  const linkedRecipes = new Map();
  for (const ingredient of recipe.ingredients) {
    if (!ingredient.reference) continue;
    const linkedName = ingredient.reference.name;
    if (linkedRecipes.has(linkedName)) continue;
    const linkedPath = findLinkedRecipePath(inputPath, linkedName);
    const [linkedRecipe] = parseRecipe(linkedPath, readFileSync(linkedPath, 'utf8'));
    const diets = listDietsCountedFor(readWrittenDiets(linkedRecipe.rawMetadata));
    linkedRecipes.set(linkedName, { title: linkedRecipe.title, diets });
  }
  return linkedRecipes;
}

function readYieldQuantities(yieldValue) {
  const quantities = [];
  for (const value of [yieldValue].flat()) {
    const isAmountAndUnit = typeof value === 'string' && value.includes('%');
    if (typeof value !== 'number' && !isAmountAndUnit) return null;
    const [probe] = parser.parse(`@yield{${value}}`);
    const quantity = probe.ingredients[0]?.quantity;
    if (!quantity || quantity.value.type === 'text') return null;
    quantities.push(quantity);
  }
  return quantities;
}

function readSource(recipe) {
  if (!recipe.source) return null;
  const rawSource = recipe.rawMetadata.get('source');
  const url = recipe.source.url ?? null;
  const name = recipe.source.name ?? new URL(url).hostname.replace(/^www\./, '');
  const address = url ? url.replace(/^https?:\/\/(www\.)?/, '') : null;
  const author = typeof rawSource === 'object' ? (rawSource.author ?? null) : null;
  const book = typeof rawSource === 'object' ? (rawSource.book ?? null) : null;
  return { name, url, address, author, book };
}

function readTimes(recipe) {
  if (typeof recipe.time === 'number') return { timeMinutes: recipe.time, prepMinutes: null, cookMinutes: null };
  return {
    timeMinutes: null,
    prepMinutes: recipe.time?.prep_time ?? null,
    cookMinutes: recipe.time?.cook_time ?? null,
  };
}

function readMetadata(recipe, yieldQuantities) {
  const metadata = recipe.rawMetadata;
  const times = readTimes(recipe);
  const writtenDiets = readWrittenDiets(metadata);
  return {
    title: recipe.title,
    description: recipe.description,
    tags: [...(recipe.tags ?? [])],
    course: recipe.course ?? null,
    cuisine: recipe.cuisine ?? null,
    diets: listDietsCountedFor(writtenDiets),
    difficulty: metadata.get('difficulty') ?? null,
    images: recipe.images ? [recipe.images].flat() : [],
    author: metadata.get('author') ?? null,
    source: readSource(recipe),
    adapted: metadata.get('adapted') === true,
    servings: metadata.get('servings') ?? null,
    whyItWorks: [metadata.get('why') ?? []].flat().map((reason) => typesetHtml(markdown.renderInline(String(reason)))),
    icons: [metadata.get('icons') ?? []].flat(),
    added: metadata.get('added'),
    updates: metadata.get('updates') ?? [],
    yield: yieldQuantities ? yieldQuantities.map(formatQuantity).join(', ') : null,
    ...times,
    totalMinutes: findTotalMinutes(times),
  };
}

// Cooklang 0.19.1 doesn't implement yield and warns on every value, even its own 24%bars form; the validator checks yield instead.
function isYieldWarning(warning) {
  return warning.includes("Unsupported value for key: 'yield'");
}

function countSourceLines(source) {
  const lines = source.split('\n');
  if (lines.at(-1) === '') lines.pop();
  return lines.length;
}

export function loadRecipe(inputPath) {
  const source = readFileSync(inputPath, 'utf8');
  const [recipe, report] = parseRecipe(inputPath, source);
  const metadata = recipe.rawMetadata;
  const yieldQuantities = metadata.has('yield') ? readYieldQuantities(metadata.get('yield')) : null;

  const { errors: parserErrors, warnings } = splitReport(report);
  const problems = findRecipeProblems({ inputPath, source, metadata, parserErrors, parserWarnings: warnings, recipe, yieldQuantities });
  if (problems.length > 0) {
    throw new Error(problems.map(problem => `${inputPath}: ${problem}`).join('\n'));
  }

  for (const warning of warnings) {
    if (!isYieldWarning(warning)) console.warn(`${inputPath}: ${warning}`);
  }

  const meta = readMetadata(recipe, yieldQuantities);
  const linkedRecipes = readLinkedRecipes(inputPath, recipe);
  const linkedDietProblems = findLinkedDietProblems(readWrittenDiets(metadata), linkedRecipes);
  if (linkedDietProblems.length > 0) {
    throw new Error(linkedDietProblems.map(problem => `${inputPath}: ${problem}`).join('\n'));
  }
  const linkedTitles = new Map([...linkedRecipes].map(([name, linkedRecipe]) => [name, linkedRecipe.title]));
  const { ingredientLocations, cookwareFirstUses } = findLocations(recipe);
  const listedIngredients = recipe.groupedIngredients
    .map(([ingredient]) => ingredient)
    .filter(ingredient => ingredient_should_be_listed(ingredient));
  const view = {
    ingredients: listedIngredients
      .flatMap(ingredient => describeListedIngredient(ingredient, recipe, linkedTitles, ingredientLocations))
      .sort((line, otherLine) => line.firstIndex - otherLine.firstIndex),
    ingredientTotals: listedIngredients.map(ingredient =>
      describeIngredientTotal(ingredient, recipe, linkedTitles, ingredientLocations)
    ),
    cookware: recipe.groupedCookware
      .filter(([cookware]) => cookware_should_be_listed(cookware))
      .map(([cookware, groupedQuantity]) => describeCookware(cookware, groupedQuantity, cookwareFirstUses)),
    sections: recipe.sections.map((section, sectionIndex) =>
      shapeSection(section, sectionIndex, recipe, linkedTitles, ingredientLocations)
    ),
    timing: readTiming(recipe),
  };
  view.leadNotes = takeLeadNotes(view.sections[0]);
  const firstSectionWithContent = view.sections.find(section => section.blocks.length > 0);
  view.hasNamedOpeningSection = Boolean(firstSectionWithContent?.name);
  const time = widenTimeForTimers(meta.totalMinutes, view.timing?.total);
  let timeLabel = null;
  if (time) {
    timeLabel = time.min === time.max ? abbreviateTimeUnits(formatDuration(time.min)) : formatTimeSummary(time.min, time.max);
  }
  const pageMeta = { ...meta, longestMinutes: time ? time.max : null };
  return { ...pageMeta, timeLabel, sourceLineCount: countSourceLines(source), linkedRecipeNames: [...linkedTitles.keys()], recipe: view, jsonLd: serializeForScript(buildRecipeJsonLd(view, pageMeta)) };
}
