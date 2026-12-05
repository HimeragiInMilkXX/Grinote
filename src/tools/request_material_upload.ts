import { tool } from "ai";
import { z } from "zod";

export const UPLOAD_ACCEPT = [ "any", "image", "pdf", "audio", "video" ] as const;
export type UploadAccept = typeof UPLOAD_ACCEPT[ number ];

/** Max files the user can add on one upload card. */
export const UPLOAD_REQUEST_MAX_FILES = 3;

/**
 * Human-in-the-loop (no execute): shows an upload card in the chat. The card saves the files as
 * materials and answers with their ids, or with skipped: true.
 */
export const requestMaterialUpload = tool({
    description:
        "Ask the user to upload reference files (sheet music, a textbook page, slides, a recording...) when the project data and existing materials are not enough to give an accurate result. " +
        "Shows an upload card in the chat; the files are saved as materials. Call list_materials first so you never ask for something already uploaded. " +
        "After calling, STOP and wait for the output. When files were uploaded, call inspect_material_file on them; when skipped, continue with clearly stated assumptions. " +
        "Use it only when the file would materially change your answer, at most once per request.",
    inputSchema: z.object({
        reason: z.string().min( 5 ).max( 300 ).describe( "Why the file is needed and what you will do with it, in the user's language (shown on the card)." ),
        wanted: z.array( z.string().max( 120 ) ).min( 1 ).max( UPLOAD_REQUEST_MAX_FILES ).describe( "What to upload, one short item each, e.g. \"弾きたい曲の楽譜（PDFまたは写真）\"." ),
        accept: z.enum( UPLOAD_ACCEPT ).optional().default( "any" ).describe( "Which file kind fits best: image, pdf, audio, video or any." ),
        link_node_ids: z.array( z.string() ).max( 5 ).optional().default( [] ).describe( "Optional exact node ids (not the root) the uploaded files should be linked to." ),
    }),
    outputSchema: z.object({
        skipped: z.boolean(),
        uploaded: z.array( z.object( { material_id: z.number(), name: z.string(), type: z.string() } ) ),
    }).describe( "The materials the user uploaded, or skipped: true" ),
});
