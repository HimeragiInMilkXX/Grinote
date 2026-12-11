import { asSpontaneous } from "./schema";

/** A 単発 record the AI refused at the report (closed as abandoned with `spontaneous.rejected`). */
export const isRejectedSpontaneous = ( row: { status?: string | null; spontaneous?: unknown } | null | undefined ): boolean =>
    !!row && row.status === "abandoned" && !!asSpontaneous( row.spontaneous )?.rejected;

/**
 * Drops the rejected 単発 records: they aren't the user's fault, so they don't break the task
 * streak and don't show anywhere (the journey only lists completed records anyway).
 */
export const withoutRejectedSpontaneous = <T extends { status?: string | null; spontaneous?: unknown }>( rows: readonly T[] ): T[] =>
    rows.filter( r => !isRejectedSpontaneous( r ) );
