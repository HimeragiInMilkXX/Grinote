/**
 * Project colors (calendar blocks, project cards, pickers).
 * `projects.color` accepts 6-digit hex codes (`#rrggbb`) and legacy preset keys
 * (supabase/migrations/20261224000001_project_color_hex.sql).
 */

export const PROJECT_COLOR_KEYS = [ "teal", "amber", "violet", "blue", "rose", "green", "orange", "cyan", "pink", "slate" ] as const;

export type LegacyProjectColorKey = typeof PROJECT_COLOR_KEYS[number];

/** Stored project color: `#rrggbb` hex code (or a legacy preset key from before the hex migration). */
export type ProjectColor = string;

export const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export type ProjectColorStyle = {
    key: LegacyProjectColorKey;
    /** Exact 6-digit hex color */
    hex: string;
    /** Japanese label for legacy presets */
    label: string;
    /** filled block: background + readable text + hover */
    solid: string;
    /** outlined / tinted block (e.g. work outside the plan) */
    soft: string;
    /** small swatch / legend dot */
    dot: string;
    /** left accent border on cards */
    accent: string;
};

export const PROJECT_COLORS: readonly ProjectColorStyle[] = [
    { key: "teal",   hex: "#0f766e", label: "ティール",   solid: "bg-teal-700 text-white hover:bg-teal-800",     soft: "border-teal-600 bg-teal-50 text-teal-900 hover:bg-teal-100 dark:bg-teal-950 dark:text-teal-100",         dot: "bg-teal-700",   accent: "border-l-teal-700" },
    { key: "amber",  hex: "#b45309", label: "アンバー",   solid: "bg-amber-700 text-white hover:bg-amber-800",   soft: "border-amber-600 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:bg-amber-950 dark:text-amber-100",   dot: "bg-amber-700",  accent: "border-l-amber-700" },
    { key: "violet", hex: "#7c3aed", label: "バイオレット", solid: "bg-violet-600 text-white hover:bg-violet-700", soft: "border-violet-500 bg-violet-50 text-violet-900 hover:bg-violet-100 dark:bg-violet-950 dark:text-violet-100", dot: "bg-violet-600", accent: "border-l-violet-600" },
    { key: "blue",   hex: "#2563eb", label: "ブルー",     solid: "bg-blue-600 text-white hover:bg-blue-700",     soft: "border-blue-500 bg-blue-50 text-blue-900 hover:bg-blue-100 dark:bg-blue-950 dark:text-blue-100",         dot: "bg-blue-600",   accent: "border-l-blue-600" },
    { key: "rose",   hex: "#e11d48", label: "ローズ",     solid: "bg-rose-600 text-white hover:bg-rose-700",     soft: "border-rose-500 bg-rose-50 text-rose-900 hover:bg-rose-100 dark:bg-rose-950 dark:text-rose-100",         dot: "bg-rose-600",   accent: "border-l-rose-600" },
    { key: "green",  hex: "#15803d", label: "グリーン",   solid: "bg-green-700 text-white hover:bg-green-800",   soft: "border-green-600 bg-green-50 text-green-900 hover:bg-green-100 dark:bg-green-950 dark:text-green-100",   dot: "bg-green-700",  accent: "border-l-green-700" },
    { key: "orange", hex: "#c2410c", label: "オレンジ",   solid: "bg-orange-700 text-white hover:bg-orange-800", soft: "border-orange-600 bg-orange-50 text-orange-900 hover:bg-orange-100 dark:bg-orange-950 dark:text-orange-100", dot: "bg-orange-700", accent: "border-l-orange-700" },
    { key: "cyan",   hex: "#0e7490", label: "シアン",     solid: "bg-cyan-700 text-white hover:bg-cyan-800",     soft: "border-cyan-600 bg-cyan-50 text-cyan-900 hover:bg-cyan-100 dark:bg-cyan-950 dark:text-cyan-100",         dot: "bg-cyan-700",   accent: "border-l-cyan-700" },
    // "pink" uses Tailwind's fuchsia shades: pink-600 is too close to rose-600 next to each other
    { key: "pink",   hex: "#c026d3", label: "ピンク",     solid: "bg-fuchsia-600 text-white hover:bg-fuchsia-700", soft: "border-fuchsia-500 bg-fuchsia-50 text-fuchsia-900 hover:bg-fuchsia-100 dark:bg-fuchsia-950 dark:text-fuchsia-100", dot: "bg-fuchsia-600", accent: "border-l-fuchsia-600" },
    { key: "slate",  hex: "#475569", label: "スレート",   solid: "bg-slate-600 text-white hover:bg-slate-700",   soft: "border-slate-500 bg-slate-50 text-slate-900 hover:bg-slate-100 dark:bg-slate-950 dark:text-slate-100",   dot: "bg-slate-600",  accent: "border-l-slate-600" },
];

const BY_KEY = new Map<string, ProjectColorStyle>( PROJECT_COLORS.map( c => [ c.key, c ] ) );

export function isHexColor( value: unknown ): value is string {

    return typeof value === "string" && HEX_COLOR_RE.test( value.trim() );

}

export function isProjectColor( value: unknown ): value is ProjectColor {

    return isHexColor( value ) || ( typeof value === "string" && BY_KEY.has( value ) );

}

/** Resolves any stored project color (hex or legacy key) to a normalized lowercase `#rrggbb` string. */
export function projectColorHex( value: string | null | undefined ): string {

    if( typeof value === "string" ) {
        const trimmed = value.trim();
        if( HEX_COLOR_RE.test( trimmed ) ) return trimmed.toLowerCase();
        const preset = BY_KEY.get( trimmed );
        if( preset ) return preset.hex;
    }

    return PROJECT_COLORS[ 0 ].hex;

}

/** Normalizes a validated project color into lowercase `#rrggbb` for storage. */
export function normalizeProjectColor( value: string ): string {

    return projectColorHex( value );

}

/** Readable text color (white or dark plum) for an arbitrary `#rrggbb` background. */
export function contrastTextForHex( hex: string ): "#ffffff" | "#1a0b15" {

    const clean = projectColorHex( hex ).slice( 1 );
    const r = parseInt( clean.slice( 0, 2 ), 16 );
    const g = parseInt( clean.slice( 2, 4 ), 16 );
    const b = parseInt( clean.slice( 4, 6 ), 16 );
    const luminance = ( 0.299 * r + 0.587 * g + 0.114 * b ) / 255;
    return luminance > 0.65 ? "#1a0b15" : "#ffffff";

}

/** Styles for a stored color; unknown values fall back to the first color. */
export function projectColorStyle( key: string | null | undefined ): ProjectColorStyle {

    return ( key ? BY_KEY.get( key ) : undefined ) ?? PROJECT_COLORS[ 0 ];

}

/** First hex color not used by the user's other projects; once all are used, cycles by count. */
export function pickDefaultColor( used: readonly ( string | null | undefined )[] ): ProjectColor {

    const taken = new Set( used.filter( isProjectColor ).map( projectColorHex ) );
    const free = PROJECT_COLORS.find( c => !taken.has( c.hex ) );

    return free ? free.hex : PROJECT_COLORS[ used.length % PROJECT_COLORS.length ].hex;

}
