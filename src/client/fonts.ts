// The pixel font is a LOCAL file in src/client/assets/fonts/ (Silkscreen, SIL OFL 1.1, license next to it).
// Any .woff2, .woff, .ttf or .otf works: it is found at build time, so the file name
// does not matter. There is deliberately NO fallback font: if the file is missing the
// game says so on screen (see FontMissing) instead of quietly using another font.

export const PIXEL_FONT_FAMILY = 'DTC Pixel';
export const FONT_FOLDER = 'src/client/assets/fonts/';

const files = import.meta.glob('./assets/fonts/*.{woff2,woff,ttf,otf}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

const FORMATS: Readonly<Record<string, string>> = {
  woff2: 'woff2',
  woff: 'woff',
  ttf: 'truetype',
  otf: 'opentype',
};

/** Registers the font with @font-face. Returns false when there is no font file. */
export function loadPixelFont(doc: Document = document): boolean {
  const names = Object.keys(files).sort();
  const first = names[0];
  if (first === undefined) {
    console.error(`Pixel font missing: put a font file in ${FONT_FOLDER}`);
    return false;
  }
  const url = files[first];
  const ext = first.split('.').pop() ?? '';
  const style = doc.createElement('style');
  style.textContent = `@font-face{font-family:'${PIXEL_FONT_FAMILY}';src:url('${url}') format('${FORMATS[ext] ?? ext}');font-display:block;}`;
  doc.head.appendChild(style);
  return true;
}
