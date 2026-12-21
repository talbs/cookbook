const LIST_MARKER = /^\s*(?:(\d+)[.)]|[-*+])\s+/;
const DASH_AFTER_TITLE = /^\s*(?:[—–-]\s*)?/;

// Each "> " line arrives as its own text item, so a list written across several lines joins the note above it.
export function shapeNotes(sectionContent) {
  const shaped = [];
  for (const content of sectionContent) {
    if (content.type !== 'text') {
      shaped.push(content);
      continue;
    }
    const previous = shaped.at(-1);
    if (previous?.type === 'note' && LIST_MARKER.test(content.value)) {
      addListItem(previous, content);
    } else {
      shaped.push(startNote(content));
    }
  }
  return shaped;
}

// A note opens with a bold title ("**Fingertip tight** — ..."), so the cook can tell whether it's worth
// opening. The title stays on show when the note opens, so the body is only what follows it.
function startNote({ value, items }) {
  let titleLength = 0;
  while (items[titleLength]?.strong && items[titleLength].link === undefined) titleLength += 1;
  const titleRuns = items.slice(0, titleLength);
  const runsAfterTitle = items.slice(titleLength);
  return {
    type: 'note',
    firstLineRuns: items,
    titleRuns,
    bodyRuns: titleRuns.length > 0 ? cutOpening(runsAfterTitle, DASH_AFTER_TITLE) : runsAfterTitle,
    listItems: [],
    isNumberedList: false,
    text: tidySpaces(value),
  };
}

function addListItem(note, { value, items }) {
  const [, number] = value.match(LIST_MARKER);
  if (note.listItems.length === 0) note.isNumberedList = number !== undefined;
  note.listItems.push(cutOpening(items, LIST_MARKER));
  note.text = tidySpaces(`${note.text} ${value.replace(LIST_MARKER, '')}`);
}

function cutOpening(runs, opening) {
  if (runs.length === 0) return [];
  const [firstRun, ...laterRuns] = runs;
  const shortenedRun = { ...firstRun, value: firstRun.value.replace(opening, '') };
  return [shortenedRun, ...laterRuns].filter(run => run.value !== '');
}

function tidySpaces(text) {
  return text.replace(/\s+/g, ' ').trim();
}

export function hasNoteBody(note) {
  return note.bodyRuns.length > 0 || note.listItems.length > 0;
}

export function splitNoteParts(note) {
  if (!note) return [];
  return note
    .split(',')
    .map(part => part.trim())
    .filter(part => part !== '');
}

// Cook moves a note part that opens like this to the later step that uses the extra, so the build stops on any other wording.
export const EXTRA_AMOUNT_OPENING = /^(plus|or) more /;
