import { z } from "zod";
import { TIMER_MODES } from "./types";

/** Validation of a timer choice / timer event sent by the client (shared by the server actions that start a task). */
export const modeSchema = z.enum( TIMER_MODES );
export const configSchema = z.object( { flowSuggestMin: z.number().int().min( 5 ).max( 240 ).optional() } ).strict().optional();
export const timerChoiceSchema = z.object( { mode: modeSchema, config: configSchema } );
