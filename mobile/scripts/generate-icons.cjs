/**
 * Zeta's icons and splash — an unofficial build, not the Theta mark.
 *
 * Draws a ζ (zeta) glyph in Inter, centred on the canvas, at every size the
 * app config needs. Uses the `sharp` that next-app already installs and the
 * Inter that ships in assets/fonts (OFL, ours to use). The glyph is picked
 * from Inter's cmap, not a hand-drawn path, so it stays sharp at any size.
 *
 * Run from the repo root: node mobile/scripts/generate-icons.cjs
 */
const fs = require("fs");
const path = require("path");
// sharp is in the workspace store (a peer of the web app's tooling); it is
// not hoisted into a node_modules/sharp symlink anywhere the app resolves
// from, so point straight into the store.
const STORE_DIR = path.join(__dirname, "../../node_modules/.pnpm");
const storeEntry = fs.readdirSync(STORE_DIR).find((d) => d.startsWith("sharp@"));
const sharp = require(path.join(STORE_DIR, storeEntry, "node_modules/sharp"));

// ζ, Greek small zeta (U+03B6), drawn in Inter SemiBold — the same face the
// app's text uses, so the icon glyph and the UI letterforms agree. Rasterised
// through SVG with the font embedded base64 (sharp honours @font-face), so
// the shape comes from the font itself and stays sharp at every size.

const FONT = path.join(__dirname, "../assets/fonts/Inter-SemiBold.ttf");
const FONT_B64 = fs.readFileSync(FONT).toString("base64");
const GLYPH = "\u03B6";
// Inter's hhea metrics (ascent/descent of the em) to place the baseline.
const ASCENT = 0.969, DESCENT = 0.242;

function svg(size, glyphHeight, { bg = null, ink = "#000" } = {}) {
  // glyphHeight is the glyph's visual height; the em box is bigger, and the
  // font's cap-to-descender span (ascent+descent of the em) covers it.
  const emSpan = ASCENT + DESCENT;         // 1.211 of the em
  const fontSize = glyphHeight / emSpan;   // font-size whose ink box ≈ glyphHeight
  // Centre the INK. The em-box centre is not the ink centre: ζ hangs low
  // (its ink reaches well below the baseline's neighbours), so raise the
  // baseline until the rendered ink is centred. Measured: Inter's zeta ink
  // spans ~1.24em tall with its centre ~0.08em below the em-box middle, so
  // bias the baseline up by that share of the font size.
  const baseline = size / 2 + (fontSize * (ASCENT - DESCENT)) / 2 - fontSize * 0.0765;
  // ζ's ink box is not centred on its advance either (the hook leans left of
  // the advance's middle), so shift the anchor left by the measured share.
  const x = size / 2 - fontSize * 0.0166;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
<defs><style>
@font-face { font-family: "Inter"; src: url("data:font/ttf;base64,${FONT_B64}") format("truetype"); font-weight: 600; }
</style></defs>
${bg ? `<rect width="${size}" height="${size}" fill="${bg}"/>` : ""}
<text x="${x}" y="${baseline}" font-family="Inter" font-weight="600" font-size="${fontSize}" text-anchor="middle" fill="${ink}">${GLYPH}</text>
</svg>`);
}

const out = "mobile/assets";
const jobs = [
  // iOS: opaque, no transparency allowed.
  ["icon.png", svg(1024, 808, { bg: "#ffffff" }), { flatten: "#ffffff" }],
  // The dock's home tab comes at its own pixel size (below); the flag keeps
  // the loop from resizing it to 1024.
  ["glyph.png", svg(26, 20), { exact: true }],
  ["glyph@3x.png", svg(78, 60), { exact: true }],
  // Android adaptive: launchers mask to a shape (often a circle) inside a 66%
  // safe zone — keep the glyph inside 660/1024.
  ["android-icon-foreground.png", svg(1024, 560)],
  ["android-icon-monochrome.png", svg(1024, 560)],
  // Splash: the glyph alone; expo-splash-screen centres it on the background.
  ["splash-icon.png", svg(1024, 900)],
  ["splash-icon-dark.png", svg(1024, 900, { ink: "#ffffff" })],
];

(async () => {
  for (const [name, buf, opt] of jobs) {
    // density 144 doubles the SVG raster; the dock glyphs must land at their
    // exact pixel size, so they take the default 72.
    let img = sharp(buf, { density: opt && opt.exact ? 72 : 144 });
    if (!(opt && opt.exact)) img = img.resize(1024, 1024);
    if (opt && opt.flatten) img = img.flatten({ background: opt.flatten }).removeAlpha();
    await img.png().toFile(path.join(out, name));
    const m = await sharp(path.join(out, name)).metadata();
    console.log(name, m.width + "x" + m.height, m.hasAlpha ? "alpha" : "opaque");
  }
})();
