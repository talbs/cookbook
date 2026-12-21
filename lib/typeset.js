export const NO_BREAK_SPACE = ' ';
export const NARROW_NO_BREAK_SPACE = ' ';

export function escapeHtml(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// A mark right after a digit is a measurement (9" pan, 2' board), so it stays straight.
export function curlQuotes(text) {
  const withApostrophes = text
    .replace(/(?<=[\p{L}\d])'(?=\p{L})/gu, '’')
    .replace(/(?<=\p{L})'/gu, '’');
  const withOpeningQuotes = withApostrophes.replace(/(?<=^|[\s([])"(?=\S)/g, '“');
  return withOpeningQuotes.replace(/(?<!\d)"/g, '”');
}

function typesetWords(text) {
  const withCurlyQuotes = curlQuotes(text.replaceAll('&quot;', '"'));
  const withRangeDashes = withCurlyQuotes.replace(/(\d)-(\d)/g, '$1–$2');
  // A number never ends a line apart from the word it counts ("6 corn tortillas", "2 tsp").
  const withGluedNumbers = withRangeDashes.replace(/(\d) (?=\S)/g, `$1${NO_BREAK_SPACE}`);
  const withMixedFractions = withGluedNumbers.replace(
    /(\d+) (\d+)\/(\d+)/g,
    `$1${NARROW_NO_BREAK_SPACE}<span class="fraction">$2/$3</span>`
  );
  return withMixedFractions.replace(/(^|[^\d>/])(\d+\/\d+)(?![\d/])/g, '$1<span class="fraction">$2</span>');
}

// Works on markup too: only the text between tags is changed.
function changeTextBetweenTags(html, changeText) {
  return String(html)
    .split(/(<[^>]*>)/)
    .map(segment => (segment.startsWith('<') ? segment : changeText(segment)))
    .join('');
}

export function typesetHtml(html) {
  return changeTextBetweenTags(html, typesetWords);
}

// "flat-leaf parsley" should never break as "flat- / leaf parsley".
export function keepHyphenatedWordsWhole(html) {
  // A fraction is its own span, so "¼-inch" arrives split by tags; join it before the plain-text pass.
  const withFractionsJoined = String(html).replace(
    /(<span class="fraction">[^<]*<\/span>-[\p{L}\d]+(?:-[\p{L}\d]+)*)/gu,
    '<span class="wa-text-nowrap">$1</span>'
  );
  return changeTextBetweenTags(withFractionsJoined, text =>
    text.replace(/[\p{L}\d]+(?:-[\p{L}\d]+)+/gu, word => `<span class="wa-text-nowrap">${word}</span>`)
  );
}

// Short ingredient names and notes wrap in narrow space; joining the last two words stops one being left alone.
export function keepLastWordsTogether(html) {
  const segments = String(html).split(/(<[^>]*>)/);
  for (let index = segments.length - 1; index >= 0; index -= 1) {
    const segment = segments[index];
    if (segment.startsWith('<')) continue;
    const lastSpace = segment.trimEnd().lastIndexOf(' ');
    if (lastSpace === -1) {
      if (segment.trim()) break;
      continue;
    }
    segments[index] = segment.slice(0, lastSpace) + NO_BREAK_SPACE + segment.slice(lastSpace + 1);
    break;
  }
  return segments.join('');
}

// The title face has no ñ. The real letter stays in the markup and the stylesheet shows the face's own n in its place.
export function showPlainLetters(html) {
  return String(html)
    .replaceAll('ñ', '<span class="plain-letter" data-base="n">ñ</span>')
    .replaceAll('Ñ', '<span class="plain-letter" data-base="N">Ñ</span>');
}

// The title face kerns nothing against its apostrophe, so one sits in wider gaps than the letters around it. The stylesheet pulls this span in.
export function tightenTitleApostrophes(html) {
  return changeTextBetweenTags(html, text => text.replace(/&#39;|['’]/g, '<span class="title-apostrophe">$&</span>'));
}

export function typesetText(text) {
  if (text === null || text === undefined) return '';
  return typesetHtml(escapeHtml(String(text)));
}
