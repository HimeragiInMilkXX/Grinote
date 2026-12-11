import { z } from "zod/v4";

/**
 * Japanese default messages for every `zod/v4` schema (MVP 8.7: Japanese-only UI).
 * Import this for its side effect where schemas run: the root layout (server), the client provider and
 * the schema modules that server actions use. Messages written in a schema still win.
 */
z.config( z.locales.ja() );
