import { HOUR_MS, startTimers } from './timers.js';
import { changeWithTransition } from './transition.js';

const page = document.querySelector('.recipe-page');
const recipe = page.querySelector('.recipe');
const modeRow = page.querySelector('.mode-row');
const stuckMarker = recipe.querySelector('.stuck-marker');
const modeSwitch = page.querySelector('.mode-switch');
const checkboxes = [...recipe.querySelectorAll('wa-checkbox[data-check]')];
const storagePrefix = 'cook-place:';
const storageKey = `${storagePrefix}${recipe.dataset.recipe}`;
// Counted from the last tap or the last timer's end, whichever is later, so a long rest is covered and last night's ticks are gone by morning.
const KEEP_MS = Number(recipe.dataset.keepHours) * HOUR_MS;
const screenToast = page.querySelector('.screen-toast');
const startOverTemplate = page.querySelector('.start-over-template');

function isKept(state) {
  return Number.isFinite(state?.keepUntil) && state.keepUntil > Date.now();
}

function parseState(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// Private windows and blocked site data make localStorage throw; the page still works for this visit.
function readSavedState() {
  try {
    const state = parseState(localStorage.getItem(storageKey));
    return isKept(state) ? state : {};
  } catch {
    return {};
  }
}

function forgetOldStates() {
  try {
    const recipeKeys = Object.keys(localStorage).filter(key => key.startsWith(storagePrefix));
    for (const key of recipeKeys) {
      if (!isKept(parseState(localStorage.getItem(key)))) localStorage.removeItem(key);
    }
  } catch {}
}

function readCheckedIds() {
  return checkboxes.filter(checkbox => checkbox.checked).map(checkbox => checkbox.dataset.check);
}

function hasPlace(checked, starts) {
  return checked.length > 0 || Object.keys(starts).length > 0;
}

function saveState() {
  const checked = readCheckedIds();
  const starts = timers.readStarts();
  try {
    if (!hasPlace(checked, starts)) {
      localStorage.removeItem(storageKey);
      return;
    }
    const keepUntil = Math.max(Date.now(), timers.readLastEnd()) + KEEP_MS;
    localStorage.setItem(storageKey, JSON.stringify({ mode: page.dataset.mode, checked, timers: starts, keepUntil }));
  } catch {}
}

function readScreenToastShown() {
  try {
    return sessionStorage.getItem('screen-toast-shown') !== null;
  } catch {
    return false;
  }
}

let isScreenToastShown = readScreenToastShown();
let runningTransition = null;

async function waitForPageReveal() {
  const root = document.documentElement;
  if (root.classList.contains('wa-cloak')) {
    await new Promise((resolve) => {
      const cloakWatcher = new MutationObserver(() => {
        if (root.classList.contains('wa-cloak')) return;
        cloakWatcher.disconnect();
        resolve();
      });
      cloakWatcher.observe(root, { attributes: true, attributeFilter: ['class'] });
    });
  }
  const pageGrid = page.shadowRoot.querySelector('[part~="base"]');
  const revealAnimations = [...page.getAnimations(), ...pageGrid.getAnimations()];
  await Promise.allSettled(revealAnimations.map((animation) => animation.finished));
}

function markScreenToastShown() {
  isScreenToastShown = true;
  try {
    sessionStorage.setItem('screen-toast-shown', '1');
  } catch {}
}

// A running view transition paints the page's snapshots over the top layer, toast included.
// The second one is the transition a recipe opened from another page arrives inside.
async function waitForViewTransitions() {
  await runningTransition?.finished;
  await document.activeViewTransition?.finished;
}

async function showToast(message, duration, { allowHtml = false } = {}) {
  const toastItem = await screenToast.create(message, {
    size: 'm',
    duration,
    allowHtml,
    icon: { name: 'bread-slice', variant: 'regular' },
  });
  toastItem.querySelector('wa-icon')?.setAttribute('animation', 'flip-360');
  return toastItem;
}

async function waitUntilToastCanShow() {
  await customElements.whenDefined('wa-toast');
  await waitForPageReveal();
  await waitForViewTransitions();
}

async function showScreenToastOnce() {
  if (isScreenToastShown) return;
  markScreenToastShown();
  await waitUntilToastCanShow();
  await showToast('Screen stays on while you cook.', 3000);
}

function applyPlace(state) {
  restoreChecks(Array.isArray(state.checked) ? state.checked : []);
  timers.replaceStarts(state.timers ?? {});
}

function startOver() {
  applyPlace({});
  saveState();
}

async function offerStartOver() {
  await waitUntilToastCanShow();
  const toastItem = await showToast(startOverTemplate.innerHTML, 8000, { allowHtml: true });
  toastItem.querySelector('.start-over-control').addEventListener('click', () => {
    startOver();
    toastItem.hide();
  });
}

function isReload() {
  return performance.getEntriesByType('navigation')[0]?.type === 'reload';
}

function isMode(value) {
  return value === 'overview' || value === 'cook';
}

// Replaced, not pushed, so Back leaves the recipe instead of flipping modes. Overview is the default and keeps the URL clean.
function writeModeToUrl(mode) {
  const url = new URL(location.href);
  if (mode === 'cook') url.searchParams.set('mode', 'cook');
  else url.searchParams.delete('mode');
  history.replaceState(history.state, '', url);
}

function showMode(mode) {
  page.dataset.mode = mode;
  modeSwitch.value = mode;
  writeModeToUrl(mode);
  timers.keepScreenAwakeWhileNeeded();
}

function findStepBeingRead() {
  const rowBottom = modeRow.getBoundingClientRect().bottom;
  const steps = recipe.querySelectorAll('.step');
  for (const step of steps) {
    const { top } = step.getBoundingClientRect();
    if (top >= rowBottom && top < window.innerHeight) return step;
  }
  // No step starts on screen, so the step running past the row is the one being read.
  for (const step of steps) {
    const { top, bottom } = step.getBoundingClientRect();
    if (bottom > rowBottom && top < window.innerHeight) return step;
  }
  return null;
}

function findLandingFor(mode) {
  const beforeStart = mode === 'cook'
    ? recipe.querySelector('.before-start')
    : recipe.querySelector('.lead-notes:has(#lead-notes-heading)');
  return beforeStart ?? recipe.querySelector('.method');
}

// The marker sits where the row starts to stick, so it reaches the top of the window as the row does.
function isModeRowStuck() {
  return stuckMarker.getBoundingClientRect().top <= 0;
}

function switchMode(mode) {
  const isStuck = isModeRowStuck();
  const heldStep = isStuck ? findStepBeingRead() : null;
  const heldStepTop = heldStep?.getBoundingClientRect().top;

  runningTransition = changeWithTransition(() => {
    showMode(mode);
    if (heldStep) {
      window.scrollBy({ top: heldStep.getBoundingClientRect().top - heldStepTop, behavior: 'instant' });
    }
    if (isStuck && (!heldStep || !isModeRowStuck())) {
      findLandingFor(mode)?.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
    saveState();
  });
}

function restoreChecks(checkedIds) {
  for (const checkbox of checkboxes) {
    checkbox.checked = checkedIds.includes(checkbox.dataset.check);
  }
}

const SCROLL_QUIET_MS = 100;

// Counts quiet time instead of waiting for scrollend, which never fires when the step is already on screen.
function waitForScrollToSettle() {
  return new Promise(resolve => {
    let quietTimer;
    function settle() {
      window.removeEventListener('scroll', restartQuietTimer);
      resolve();
    }
    function restartQuietTimer() {
      clearTimeout(quietTimer);
      quietTimer = setTimeout(settle, SCROLL_QUIET_MS);
    }
    window.addEventListener('scroll', restartQuietTimer);
    restartQuietTimer();
  });
}

function markArrivedStep(step) {
  for (const arrivedStep of recipe.querySelectorAll('.step.is-arrived')) {
    arrivedStep.classList.remove('is-arrived');
  }
  // Reading a size makes the browser notice the class is gone, so marking the same step again replays the animation.
  step.offsetWidth;
  step.classList.add('is-arrived');
}

function findStepByHash(hash) {
  const target = document.getElementById(hash.slice(1));
  return target?.matches('.step') ? target : null;
}

// The browser scrolls to a linked step only once the page is revealed.
async function markLinkedStep() {
  const linkedStep = findStepByHash(location.hash);
  if (!linkedStep) return;
  await waitForPageReveal();
  await waitForScrollToSettle();
  markArrivedStep(linkedStep);
}

const recipeAddress = document.querySelector('link[rel="canonical"]')?.href;
const recipeTitle = document.querySelector('meta[property="og:title"]')?.content;
const hasShareSheet = typeof navigator.share === 'function';
const isTouchFirst = window.matchMedia('(pointer: coarse)').matches;
const hasClipboard = Boolean(navigator.clipboard);
let linkCopiedToast = null;
let isLinkCopiedToastQueued = false;

async function showLinkCopiedToast() {
  if (isLinkCopiedToastQueued || linkCopiedToast?.isConnected) return;
  isLinkCopiedToastQueued = true;
  try {
    await customElements.whenDefined('wa-toast');
    await waitForViewTransitions();
    linkCopiedToast = await showToast('Link Copied', 2000);
  } finally {
    isLinkCopiedToastQueued = false;
  }
}

async function copyRecipeAddress() {
  try {
    await navigator.clipboard.writeText(recipeAddress);
  } catch {
    return;
  }
  await showLinkCopiedToast();
}

async function shareRecipe() {
  try {
    await navigator.share({ title: recipeTitle, url: recipeAddress });
  } catch (error) {
    if (error.name === 'AbortError') return;
    await copyRecipeAddress();
  }
}

function chooseShareAction() {
  if (hasShareSheet && isTouchFirst) return shareRecipe;
  if (hasClipboard) return copyRecipeAddress;
  return null;
}

function revealShareControls() {
  const shareOnClick = chooseShareAction();
  if (!shareOnClick) return;

  for (const shareControl of page.querySelectorAll('.share-control')) {
    shareControl.addEventListener('click', shareOnClick);
    shareControl.hidden = false;
  }
}

forgetOldStates();
const savedState = readSavedState();
const timers = startTimers({
  root: recipe,
  savedStarts: savedState.timers ?? {},
  onChange: saveState,
  isCooking: () => page.dataset.mode === 'cook',
  onScreenHeld: showScreenToastOnce,
});
const linkedMode = new URLSearchParams(location.search).get('mode');
if (isMode(linkedMode)) showMode(linkedMode);
else if (isMode(savedState.mode)) showMode(savedState.mode);
if (Array.isArray(savedState.checked)) restoreChecks(savedState.checked);
if (isMode(linkedMode)) saveState();
if (hasPlace(readCheckedIds(), timers.readStarts()) && !isReload()) offerStartOver();
revealShareControls();
modeRow.hidden = false;

modeSwitch.addEventListener('change', () => {
  if (page.dataset.mode === modeSwitch.value) return;
  switchMode(modeSwitch.value);
});

// A printed page can't be clicked back to, so each sheet's footer carries the address it came from.
// Only the browser knows the host, so the rule is written here; site.css styles the box.
const pageAddress = (location.host + location.pathname).replaceAll('\\', '').replaceAll('"', '');
const printAddressStyle = document.createElement('style');
printAddressStyle.textContent = `@page { @bottom-center { content: "${pageAddress}"; } }`;
document.head.append(printAddressStyle);

for (const printControl of page.querySelectorAll('.print-control')) {
  printControl.addEventListener('click', () => window.print());
}

recipe.addEventListener('change', event => {
  const checkbox = event.target;
  if (!checkboxes.includes(checkbox)) return;
  checkbox.classList.add('is-touched');
  saveState();
});

recipe.addEventListener('click', async event => {
  const timingRow = event.target.closest('a.timing-row');
  if (!timingRow) return;
  await waitForScrollToSettle();
  markArrivedStep(findStepByHash(timingRow.hash));
});

// Cleared once it has played, so switching modes can't play it again.
recipe.addEventListener('animationend', event => {
  if (event.animationName !== 'arrival-leave' && event.animationName !== 'arrival-hold') return;
  event.target.closest('.step').classList.remove('is-arrived');
});

markLinkedStep();

// Another tab on this recipe saved; follow it so the two don't overwrite each other's ticks.
window.addEventListener('storage', event => {
  if (event.key !== storageKey) return;
  applyPlace(parseState(event.newValue) ?? {});
});
