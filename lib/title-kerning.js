import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import * as harfbuzz from 'harfbuzzjs';
import subsetFont from 'subset-font';
import { TITLE_FONT_PATH } from './font-paths.js';

// Free Lunch has no kerning pair for its apostrophe, which sits 0.04em clear of its box on each side.
// .title-apostrophe in site.css pulls it in by the same amount where the browser does the kerning.
const APOSTROPHE_TUCK_IN_EMS = 0.045;

// The title font is a WOFF2, which HarfBuzz can't read. Subsetting is the converter the build already has, and it wants
// to be told which characters to keep: Latin capitals, digits, punctuation and accents cover every listing title.
function listTitleCharacters() {
  let characters = '‘’“”–—';
  for (let codePoint = 0x20; codePoint <= 0xff; codePoint += 1) {
    characters += String.fromCodePoint(codePoint);
  }
  return characters;
}

function measureNoKerning(word) {
  return [...word].map(() => 0);
}

// Returns a function that gives, for each letter of a word set in capitals, how far the title font pulls the next letter
// toward it, in ems. The font isn't in the repo, so a build without it gets zeros.
export async function loadTitleKerning() {
  if (!existsSync(TITLE_FONT_PATH)) return measureNoKerning;

  const fontFile = await subsetFont(await readFile(TITLE_FONT_PATH), listTitleCharacters(), { targetFormat: 'sfnt' });
  const face = new harfbuzz.Face(new harfbuzz.Blob(fontFile));
  const font = new harfbuzz.Font(face);

  return function measureKerning(word) {
    const letters = [...word];
    const buffer = new harfbuzz.Buffer();
    buffer.addText(word.toUpperCase());
    buffer.guessSegmentProperties();
    harfbuzz.shape(font, buffer);
    const glyphs = buffer.getGlyphInfos();
    const positions = buffer.getGlyphPositions();
    // A letter that capitalizes to two (ß) or joins its neighbor would put the numbers on the wrong letters.
    if (glyphs.length !== letters.length) return measureNoKerning(word);

    const kerningInEms = glyphs.map((glyph, index) => {
      const kerningInUnits = positions[index].xAdvance - font.glyphHAdvance(glyph.codepoint);
      return kerningInUnits / face.upem;
    });

    letters.forEach((letter, index) => {
      if (letter !== '’' && letter !== "'") return;
      kerningInEms[index] -= APOSTROPHE_TUCK_IN_EMS;
      if (index > 0) kerningInEms[index - 1] -= APOSTROPHE_TUCK_IN_EMS;
    });

    return kerningInEms.map(kerning => Math.round(kerning * 1000) / 1000);
  };
}
