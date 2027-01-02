# Initialis, in part

The drawing engine of [Initialis](https://github.com/azlen/initialis) at commit `6cf93f7d3d`, copyright 2026 Azlen Elza, under the MIT License in `LICENSE`.

These files are unchanged: `compose.js`, `field.js`, `fill.js`, `frame.js`, `ornament.js`, `outline.js`, `patterns.js`, `shapes.js`, `texture.js`, `util.js`, `ink.js`, `params.js`, `kinds/names.js` and every file in the folders under `kinds/`. Only the parts Pagewise's styles use are here.

Pagewise wrote these in place of the originals, so that nothing is fetched or loaded while it runs: `fonts.js` reads letter outlines from an object, `kinds.js` lists the parts that are here, and `blob/blob.js` stands in for a feature Pagewise does not use. It also added the `.d.ts` files.

`src/initials/letters.json` holds the outlines of Rosarivo's capitals, copyright 2011 UGR Design (www.ugrdesign.com.ar), with Reserved Font Names "Rosarivo", "Rosarivo Pro" and "Rosarivo UGR", under the SIL Open Font License 1.1 in `OFL.txt`.
