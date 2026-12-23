/**
 * Spread this AFTER the other props on every text input: no browser suggestions / autofill and no password-manager
 * overlay (the data-* flags cover 1Password, LastPass and Bitwarden). `autoComplete` is forced to "off" even when a
 * caller asks for something else; docs/ui-migration.md Section 3 rule 8.
 */
export const NO_AUTOFILL = {
    autoComplete: "off",
    "data-1p-ignore": true,
    "data-lpignore": "true",
    "data-bwignore": "true",
    "data-form-type": "other",
} as const;
