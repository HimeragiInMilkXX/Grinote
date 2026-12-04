/**
 * Renders the inventory item icons to public/items/<kind folder>/<key>.png (256×256) with sharp.
 *
 *   npm run items:icons
 *
 * Reads the catalog (src/lib/inventory/catalog.ts) so every item gets an icon:
 *  - foods / ingredients / enhancements: their own glyph from glyphs.mjs
 *  - recipes: the food on a plate with the ingredient as a badge
 *  - discoveries: an open book with the enhancement it unlocks
 * A missing glyph fails the run. A hand-made PNG can replace any output file (then don't re-run
 * the script for that item, or remove its glyph so it's skipped with `--keep-existing`).
 */

import sharp from "sharp";
import { mkdir, access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DISCOVERIES, ENHANCEMENTS, FOODS, INGREDIENTS, ITEM_IMAGE_FOLDER, RECIPES } from "../../src/lib/inventory/catalog.ts";
import { ENHANCEMENT_GLYPHS, FOOD_GLYPHS, INGREDIENT_GLYPHS } from "./glyphs.mjs";

const root = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), "../.." );
const outDir = path.join( root, "public", "items" );
const keepExisting = process.argv.includes( "--keep-existing" );
const SIZE = 256;

/** Background palette per kind: [inner, outer, border]. */
const FRAMES = {
    food: [ "#fff8e1", "#ffe0b2", "#f6b26b" ],
    ingredient: [ "#f1f8e9", "#dcedc8", "#9ccc65" ],
    recipe: [ "#fff3e0", "#ffccbc", "#ff8a65" ],
    standard: [ "#e3f2fd", "#bbdefb", "#64b5f6" ],
    rare: [ "#f3e5f5", "#e1bee7", "#ffb300" ],
    discovery: [ "#efebe9", "#d7ccc8", "#8d6e63" ],
};

let uid = 0;

/** Makes gradient ids unique when several glyphs share one SVG. */
function scopeIds( glyph ) {

    const suffix = `_${++uid}`;
    return glyph.replace( /id="([^"]+)"/g, `id="$1${suffix}"` ).replace( /url\(#([^)]+)\)/g, `url(#$1${suffix})` );

}

function frame( kind, body ) {

    const [ inner, outer, border ] = FRAMES[kind];
    const rare = kind === "rare";

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 120 120">
        <defs>
            <radialGradient id="bg" cx=".5" cy=".42" r=".7"><stop offset="0" stop-color="${inner}"/><stop offset="1" stop-color="${outer}"/></radialGradient>
        </defs>
        <rect x="3" y="3" width="114" height="114" rx="24" fill="url(#bg)" stroke="${border}" stroke-width="${rare ? 5 : 3}"/>
        ${rare ? `<path d="M100 10 L103 18 L111 20 L103 22 L100 30 L97 22 L89 20 L97 18 Z" fill="#ffd54f"/>` : ""}
        ${body}
    </svg>`;

}

const place = ( glyph, x, y, scale ) => `<g transform="translate(${x} ${y}) scale(${scale})">${scopeIds( glyph )}</g>`;

function single( kind, glyph ) {

    return frame( kind, place( glyph, 14, 14, 0.92 ) );

}

function recipeIcon( foodGlyph, ingredientGlyph ) {

    return frame( "recipe", `
        <ellipse cx="60" cy="78" rx="48" ry="16" fill="#fafafa" stroke="#e0e0e0" stroke-width="2"/>
        <ellipse cx="60" cy="76" rx="36" ry="10" fill="#f5f5f5"/>
        ${place( foodGlyph, 22, 18, 0.72 )}
        <circle cx="94" cy="28" r="20" fill="#fff" stroke="#ff8a65" stroke-width="2.5"/>
        ${place( ingredientGlyph, 78, 12, 0.32 )}
        <path d="M12 22 Q18 14 24 22 M18 12 Q24 4 30 12" stroke="#ffab91" stroke-width="2.5" fill="none" stroke-linecap="round"/>` );

}

function discoveryIcon( enhancementGlyph ) {

    return frame( "discovery", `
        <path d="M12 34 Q36 26 60 36 Q84 26 108 34 V98 Q84 90 60 100 Q36 90 12 98 Z" fill="#fffdf7" stroke="#8d6e63" stroke-width="2.5"/>
        <path d="M60 36 V100" stroke="#8d6e63" stroke-width="2"/>
        <path d="M20 48 Q34 44 50 49 M20 58 Q34 54 50 59 M20 68 Q34 64 50 69 M20 78 Q34 74 50 79" stroke="#bcaaa4" stroke-width="2" fill="none"/>
        ${place( enhancementGlyph, 62, 44, 0.44 )}
        <path d="M60 8 L64 18 L74 20 L64 22 L60 32 L56 22 L46 20 L56 18 Z" fill="#ffd54f"/>` );

}

async function exists( file ) {

    try { await access( file ); return true; } catch { return false; }

}

async function write( kind, key, svg ) {

    const dir = path.join( outDir, ITEM_IMAGE_FOLDER[kind] );
    await mkdir( dir, { recursive: true } );
    const file = path.join( dir, `${key}.png` );
    if( keepExisting && await exists( file ) ) return;
    await sharp( Buffer.from( svg ) ).resize( SIZE, SIZE ).png( { compressionLevel: 9 } ).toFile( file );

}

function need( map, key, what ) {

    if( !map[key] ) throw new Error( `Missing glyph for ${what} "${key}" in scripts/items/glyphs.mjs` );
    return map[key];

}

const jobs = [];

for( const f of FOODS ) jobs.push( write( "food", f.key, single( "food", need( FOOD_GLYPHS, f.key, "food" ) ) ) );
for( const i of INGREDIENTS ) jobs.push( write( "ingredient", i.key, single( "ingredient", need( INGREDIENT_GLYPHS, i.key, "ingredient" ) ) ) );
for( const e of ENHANCEMENTS ) jobs.push( write( "enhancement", e.key, single( e.rarity, need( ENHANCEMENT_GLYPHS, e.key, "enhancement" ) ) ) );
for( const r of RECIPES ) jobs.push( write( "recipe", r.key, recipeIcon( need( FOOD_GLYPHS, r.food, "food" ), need( INGREDIENT_GLYPHS, r.ingredient, "ingredient" ) ) ) );
for( const d of DISCOVERIES ) jobs.push( write( "discovery", d.key, discoveryIcon( need( ENHANCEMENT_GLYPHS, d.enhancement, "enhancement" ) ) ) );

await Promise.all( jobs );

console.log( `Rendered ${jobs.length} item icons to ${path.relative( root, outDir )}` );
