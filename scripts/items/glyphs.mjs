/**
 * Hand-written SVG glyphs of the inventory items, drawn in a 100×100 box.
 * Used by render-icons.mjs. To add an item icon: add a glyph here with the item's catalog key
 * (src/lib/inventory/catalog.ts) and run `npm run items:icons`.
 * Recipes and discoveries are composed automatically from their food/ingredient/enhancement glyphs.
 */

// ---- basic foods ---------------------------------------------------------------------------------

export const FOOD_GLYPHS = {

    fresh_fish: `
        <defs><linearGradient id="fish" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7cc7ff"/><stop offset="1" stop-color="#2f6fd0"/></linearGradient></defs>
        <path d="M78 50 L94 34 L92 50 L94 66 Z" fill="#2f6fd0"/>
        <ellipse cx="46" cy="50" rx="34" ry="19" fill="url(#fish)"/>
        <path d="M40 32 Q50 22 60 33" fill="#5aa8f0"/>
        <path d="M44 68 Q52 76 58 67" fill="#5aa8f0"/>
        <path d="M30 40 Q36 50 30 60" stroke="#1d4f9e" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        <circle cx="22" cy="46" r="4.5" fill="#fff"/><circle cx="21" cy="46" r="2.4" fill="#10213f"/>
        <path d="M50 44 Q58 50 50 56 M60 44 Q68 50 60 56" stroke="#bfe3ff" stroke-width="2" fill="none" opacity=".7"/>`,

    prime_meat: `
        <path d="M18 56 C14 34 36 18 58 22 C80 26 88 44 82 60 C76 76 52 82 36 76 C26 72 20 66 18 56 Z" fill="#c2413b"/>
        <path d="M24 56 C22 40 38 28 56 30 C74 32 80 46 76 58 C72 70 54 74 40 70 C30 67 25 62 24 56 Z" fill="#e0675c"/>
        <path d="M34 46 Q46 40 58 48 Q66 54 70 50 M38 60 Q50 56 62 62" stroke="#fbe3dc" stroke-width="3" fill="none" stroke-linecap="round"/>
        <rect x="74" y="60" width="18" height="8" rx="4" transform="rotate(35 83 64)" fill="#f6efe2"/>
        <circle cx="90" cy="74" r="5" fill="#f6efe2"/><circle cx="84" cy="79" r="5" fill="#f6efe2"/>`,

    wild_apple: `
        <defs><radialGradient id="apple" cx=".35" cy=".35" r=".7"><stop offset="0" stop-color="#ff8a80"/><stop offset="1" stop-color="#c62828"/></radialGradient></defs>
        <path d="M50 30 C34 18 12 28 14 52 C16 76 34 90 50 82 C66 90 84 76 86 52 C88 28 66 18 50 30 Z" fill="url(#apple)"/>
        <path d="M50 30 Q48 18 54 10" stroke="#6d4c41" stroke-width="4" fill="none" stroke-linecap="round"/>
        <path d="M54 18 Q70 8 78 20 Q64 28 54 18 Z" fill="#66bb6a"/>
        <ellipse cx="32" cy="44" rx="6" ry="10" fill="#fff" opacity=".35" transform="rotate(20 32 44)"/>`,

    forest_berries: `
        <path d="M30 22 Q50 10 66 22 Q50 30 30 22 Z" fill="#43a047"/>
        <path d="M48 20 L50 34" stroke="#2e7d32" stroke-width="3"/>
        <circle cx="34" cy="50" r="15" fill="#5e35b1"/><circle cx="62" cy="48" r="15" fill="#c2185b"/>
        <circle cx="48" cy="72" r="16" fill="#3949ab"/><circle cx="72" cy="72" r="11" fill="#8e24aa"/>
        <circle cx="29" cy="45" r="3.5" fill="#fff" opacity=".5"/><circle cx="57" cy="43" r="3.5" fill="#fff" opacity=".5"/>
        <circle cx="43" cy="67" r="3.5" fill="#fff" opacity=".5"/><circle cx="69" cy="68" r="2.5" fill="#fff" opacity=".5"/>`,

    wild_mushroom: `
        <path d="M38 52 L34 86 Q50 92 66 86 L62 52 Z" fill="#f3e5c8"/>
        <path d="M40 60 Q50 64 60 60" stroke="#d7c49e" stroke-width="2" fill="none"/>
        <path d="M10 56 C10 26 32 12 50 12 C68 12 90 26 90 56 Q50 66 10 56 Z" fill="#d84315"/>
        <circle cx="32" cy="34" r="6" fill="#fff3e0"/><circle cx="56" cy="24" r="5" fill="#fff3e0"/>
        <circle cx="72" cy="42" r="6.5" fill="#fff3e0"/><circle cx="46" cy="46" r="4" fill="#fff3e0"/>`,

    golden_carrot: `
        <defs><linearGradient id="carrot" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffd54f"/><stop offset="1" stop-color="#f57c00"/></linearGradient></defs>
        <path d="M42 20 Q30 6 22 12 Q30 20 40 24 Z M50 18 Q50 2 60 4 Q58 16 52 22 Z M58 22 Q74 10 80 18 Q70 26 58 28 Z" fill="#43a047"/>
        <path d="M36 26 C48 18 66 22 70 34 L30 90 Q24 92 24 86 Z" fill="url(#carrot)"/>
        <path d="M42 40 L50 44 M36 54 L44 58 M32 68 L38 71" stroke="#e65100" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M56 30 L62 32" stroke="#fff8e1" stroke-width="3" stroke-linecap="round" opacity=".8"/>`,

    sun_grain: `
        <path d="M50 92 Q48 60 52 20" stroke="#c8a24a" stroke-width="4" fill="none" stroke-linecap="round"/>
        ${[ 0, 1, 2, 3, 4 ].map( i => `
        <ellipse cx="${41 - i * 0.6}" cy="${30 + i * 11}" rx="7" ry="11" transform="rotate(-30 ${41 - i * 0.6} ${30 + i * 11})" fill="#fbc02d"/>
        <ellipse cx="${62 - i * 0.6}" cy="${30 + i * 11}" rx="7" ry="11" transform="rotate(30 ${62 - i * 0.6} ${30 + i * 11})" fill="#f9a825"/>` ).join( "" )}
        <ellipse cx="52" cy="16" rx="6" ry="10" fill="#ffd54f"/>
        <circle cx="80" cy="20" r="9" fill="#ffeb3b" opacity=".85"/>`,

    mystic_egg: `
        <defs><radialGradient id="egg" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#f3e5f5"/><stop offset=".55" stop-color="#b39ddb"/><stop offset="1" stop-color="#5e35b1"/></radialGradient></defs>
        <path d="M50 10 C26 10 16 46 18 62 C20 82 34 92 50 92 C66 92 80 82 82 62 C84 46 74 10 50 10 Z" fill="url(#egg)"/>
        <path d="M30 56 L40 50 L50 58 L60 50 L70 56" stroke="#fff" stroke-width="2.5" fill="none" opacity=".7"/>
        <path d="M74 22 L76 28 L82 30 L76 32 L74 38 L72 32 L66 30 L72 28 Z" fill="#fff59d"/>
        <path d="M24 30 L25 33 L28 34 L25 35 L24 38 L23 35 L20 34 L23 33 Z" fill="#fff59d"/>`,

};

// ---- supplementary ingredients -------------------------------------------------------------------

export const INGREDIENT_GLYPHS = {

    moon_herb: `
        <path d="M70 12 A16 16 0 1 0 86 34 A12 12 0 1 1 70 12 Z" fill="#fff59d"/>
        <path d="M44 92 Q46 60 40 30" stroke="#558b2f" stroke-width="3.5" fill="none" stroke-linecap="round"/>
        <path d="M42 40 Q22 34 20 18 Q36 22 42 40 Z M43 56 Q66 52 70 36 Q52 38 43 56 Z M44 72 Q24 70 18 56 Q36 56 44 72 Z" fill="#9ccc65"/>
        <path d="M42 40 Q30 30 24 22 M43 56 Q56 46 64 40" stroke="#dcedc8" stroke-width="1.5" fill="none"/>`,

    crystal_salt: `
        <path d="M12 86 Q50 50 88 86 Z" fill="#eceff1"/>
        <path d="M30 60 L40 40 L50 60 L40 70 Z" fill="#b3e5fc"/><path d="M40 40 L50 60 L40 70 Z" fill="#81d4fa"/>
        <path d="M50 64 L62 36 L74 64 L62 74 Z" fill="#e1f5fe"/><path d="M62 36 L74 64 L62 74 Z" fill="#b3e5fc"/>
        <path d="M22 76 L28 64 L34 76 Z" fill="#b3e5fc"/>
        <path d="M80 24 L82 30 L88 32 L82 34 L80 40 L78 34 L72 32 L78 30 Z" fill="#fff"/>`,

    golden_honey: `
        <rect x="26" y="34" width="48" height="54" rx="12" fill="#ffb300"/>
        <rect x="30" y="40" width="40" height="44" rx="9" fill="#ffca28"/>
        <rect x="22" y="22" width="56" height="14" rx="5" fill="#8d6e63"/>
        <path d="M34 36 Q34 48 40 48 Q44 48 44 40" fill="#ffb300"/>
        <path d="M36 54 L44 50 L52 54 L52 62 L44 66 L36 62 Z" fill="none" stroke="#ff8f00" stroke-width="2.5"/>
        <ellipse cx="62" cy="58" rx="4" ry="9" fill="#fff8e1" opacity=".6"/>`,

    silken_milk: `
        <path d="M36 10 H64 V24 L74 40 V88 Q74 92 70 92 H30 Q26 92 26 88 V40 L36 24 Z" fill="#fafafa" stroke="#cfd8dc" stroke-width="2"/>
        <rect x="34" y="6" width="32" height="8" rx="3" fill="#64b5f6"/>
        <rect x="26" y="50" width="48" height="24" fill="#bbdefb"/>
        <path d="M40 62 Q50 54 60 62" stroke="#1e88e5" stroke-width="3" fill="none" stroke-linecap="round"/>`,

    spirit_garlic: `
        <ellipse cx="50" cy="58" rx="40" ry="34" fill="#b2ebf2" opacity=".35"/>
        <path d="M50 20 C34 34 22 46 24 64 C26 82 40 88 50 88 C60 88 74 82 76 64 C78 46 66 34 50 20 Z" fill="#fafafa"/>
        <path d="M50 22 C44 40 42 62 50 88 M50 22 C56 40 58 62 50 88 M36 36 C30 52 32 72 40 86 M64 36 C70 52 68 72 60 86" stroke="#d7ccc8" stroke-width="2" fill="none"/>
        <path d="M46 20 Q50 8 56 6" stroke="#9ccc65" stroke-width="4" fill="none" stroke-linecap="round"/>
        <circle cx="42" cy="62" r="3" fill="#4dd0e1"/><circle cx="58" cy="62" r="3" fill="#4dd0e1"/>`,

    sun_oil: `
        <circle cx="74" cy="24" r="10" fill="#ffee58"/>
        <g stroke="#ffee58" stroke-width="3" stroke-linecap="round"><path d="M74 6 V10 M74 38 V42 M56 24 H60 M88 24 H92 M62 12 L65 15 M86 12 L83 15"/></g>
        <path d="M40 12 H52 V30 Q70 40 70 62 V84 Q70 92 62 92 H30 Q22 92 22 84 V62 Q22 40 40 30 Z" fill="#ffa000"/>
        <path d="M28 62 Q28 46 44 38 V60 Z" fill="#ffca28" opacity=".7"/>
        <rect x="38" y="6" width="16" height="8" rx="2" fill="#6d4c41"/>`,

    golden_butter: `
        <ellipse cx="50" cy="76" rx="42" ry="12" fill="#e0e0e0"/>
        <path d="M18 54 L58 40 L84 54 L44 68 Z" fill="#fff59d"/>
        <path d="M18 54 L44 68 V80 L18 66 Z" fill="#fbc02d"/>
        <path d="M44 68 L84 54 V66 L44 80 Z" fill="#fdd835"/>
        <path d="M54 50 Q62 46 70 50" stroke="#f9a825" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,

    star_blossom: `
        <path d="M50 8 L60 36 L90 36 L66 54 L76 84 L50 66 L24 84 L34 54 L10 36 L40 36 Z" fill="#f48fb1"/>
        <path d="M50 22 L56 40 L74 40 L60 50 L66 68 L50 58 L34 68 L40 50 L26 40 L44 40 Z" fill="#f8bbd0"/>
        <circle cx="50" cy="47" r="8" fill="#fff176"/>`,

};

// ---- enhancements --------------------------------------------------------------------------------

export const ENHANCEMENT_GLYPHS = {

    dew_of_renewal: `
        <defs><radialGradient id="dew" cx=".35" cy=".55" r=".7"><stop offset="0" stop-color="#e0f7fa"/><stop offset="1" stop-color="#00acc1"/></radialGradient></defs>
        <path d="M50 8 C60 30 78 46 78 64 A28 28 0 0 1 22 64 C22 46 40 30 50 8 Z" fill="url(#dew)"/>
        <ellipse cx="38" cy="62" rx="5" ry="10" fill="#fff" opacity=".7"/>
        <path d="M78 20 L80 26 L86 28 L80 30 L78 36 L76 30 L70 28 L76 26 Z" fill="#fff"/>`,

    elixir_of_renewal: `
        <defs><radialGradient id="elixir" cx=".4" cy=".4" r=".7"><stop offset="0" stop-color="#fce4ec"/><stop offset="1" stop-color="#d81b60"/></radialGradient></defs>
        <rect x="42" y="8" width="16" height="10" rx="2" fill="#8d6e63"/>
        <path d="M42 18 H58 V34 A30 30 0 1 1 42 34 Z" fill="#f3e5f5" opacity=".9"/>
        <circle cx="50" cy="62" r="24" fill="url(#elixir)"/>
        <circle cx="42" cy="54" r="5" fill="#fff" opacity=".6"/><circle cx="58" cy="70" r="3" fill="#fff" opacity=".5"/>`,

    crystal_of_momentum: `
        <path d="M8 40 H24 M4 52 H22 M10 64 H26" stroke="#90caf9" stroke-width="4" stroke-linecap="round"/>
        <path d="M58 8 L82 32 L66 90 L42 90 L34 32 Z" fill="#42a5f5"/>
        <path d="M58 8 L66 90 L82 32 Z" fill="#1e88e5"/><path d="M58 8 L34 32 L50 44 Z" fill="#90caf9"/>
        <path d="M50 44 L58 8 L66 90 Z" fill="#64b5f6" opacity=".7"/>`,

    shard_of_ascension: `
        <path d="M50 4 L72 40 L58 92 L42 92 L28 40 Z" fill="#7e57c2"/>
        <path d="M50 4 L72 40 L58 92 Z" fill="#5e35b1"/><path d="M50 4 L28 40 L50 34 Z" fill="#b39ddb"/>
        <path d="M84 70 V30 M74 40 L84 28 L94 40" stroke="#ffd54f" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,

    fragment_of_time: `
        <path d="M50 12 A38 38 0 0 1 88 50 L50 50 Z" fill="#ffe082" stroke="#ff8f00" stroke-width="3"/>
        <path d="M50 50 L88 50 A38 38 0 0 1 60 86 L56 70 L46 66 Z" fill="#fff8e1" stroke="#ff8f00" stroke-width="3" stroke-linejoin="round"/>
        <path d="M50 50 L50 24 M50 50 L72 58" stroke="#5d4037" stroke-width="4" stroke-linecap="round"/>
        <circle cx="50" cy="50" r="4" fill="#5d4037"/>
        <path d="M24 30 L32 38 M18 52 L30 52 M24 74 L32 66" stroke="#ffb300" stroke-width="3" stroke-linecap="round" stroke-dasharray="3 4"/>`,

    hourglass_of_eternity: `
        <rect x="20" y="8" width="60" height="10" rx="4" fill="#ffb300"/><rect x="20" y="82" width="60" height="10" rx="4" fill="#ffb300"/>
        <path d="M28 18 H72 Q72 42 54 50 Q72 58 72 82 H28 Q28 58 46 50 Q28 42 28 18 Z" fill="#fff8e1" stroke="#ffb300" stroke-width="3"/>
        <path d="M36 26 H64 Q62 40 50 46 Q38 40 36 26 Z" fill="#ffd54f"/>
        <path d="M36 80 Q42 66 50 64 Q58 66 64 80 Z" fill="#ffd54f"/>
        <path d="M50 46 V64" stroke="#ffd54f" stroke-width="2" stroke-dasharray="2 3"/>`,

    leaf_of_harmony: `
        <path d="M16 84 C14 44 44 14 86 14 C86 56 58 86 16 84 Z" fill="#66bb6a"/>
        <path d="M16 84 C34 64 52 44 80 20" stroke="#2e7d32" stroke-width="3.5" fill="none" stroke-linecap="round"/>
        <path d="M34 66 L28 50 M46 54 L42 36 M58 42 L56 28 M40 60 L56 62 M52 48 L68 50" stroke="#a5d6a7" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M62 70 Q74 62 80 72 Q74 82 66 76" stroke="#c8e6c9" stroke-width="3" fill="none" stroke-linecap="round"/>`,

    gem_of_affection: `
        <defs><linearGradient id="heart" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff8a80"/><stop offset="1" stop-color="#c2185b"/></linearGradient></defs>
        <path d="M50 88 L14 48 L28 22 H44 L50 32 L56 22 H72 L86 48 Z" fill="url(#heart)"/>
        <path d="M14 48 H86 M28 22 L38 48 L50 88 L62 48 L72 22 M44 22 L38 48 M56 22 L62 48" stroke="#ffcdd2" stroke-width="2" fill="none" opacity=".8"/>
        <path d="M30 30 L36 40" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".8"/>`,

};
