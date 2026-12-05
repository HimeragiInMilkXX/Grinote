import type { Material } from "@/types/materials";

/**
 * Which stored material files the assistant can look at (inspect_material_file) and how.
 * Client-safe. The file goes to Gemini only: images / PDFs inline, audio / video through the
 * Files API (see src/lib/materials/inspect.ts).
 */

export type MaterialFileKind = "image" | "pdf" | "audio" | "video";

const MB = 1024 * 1024;

export const MATERIAL_INSPECT_LIMITS: Record<MaterialFileKind, { maxBytes: number; mimes: Record<string, string> }> = {
    image: {
        maxBytes: 20 * MB,
        mimes: { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", heic: "image/heic", heif: "image/heif" },
    },
    pdf: {
        maxBytes: 20 * MB,
        mimes: { pdf: "application/pdf" },
    },
    audio: {
        maxBytes: 100 * MB,
        mimes: { mp3: "audio/mpeg", wav: "audio/wav", aac: "audio/aac", ogg: "audio/ogg", flac: "audio/flac", m4a: "audio/mp4", aiff: "audio/aiff", aif: "audio/aiff" },
    },
    video: {
        maxBytes: 200 * MB,
        mimes: { mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm", mpeg: "video/mpeg", mpg: "video/mpeg", m4v: "video/mp4" },
    },
};

/** Characters of the model's findings returned to the chat model. */
export const MATERIAL_INSPECT_MAX_CHARS = 4000;

/** A material whose `link` is a file in the materials_media bucket (not an external URL). */
export const isStoredFile = ( m: Pick<Material, "type" | "link"> ) =>
    ( m.type === "readonlys" || m.type === "playables" ) && !!m.link && !/^https?:\/\//i.test( m.link ) && m.link.includes( "materials/" );

/** File kind + MIME type from the stored path's extension. null = a format the assistant can't read. */
export function materialFileInfo( m: Pick<Material, "type" | "link"> ): { kind: MaterialFileKind; mime: string } | null {

    if( !isStoredFile( m ) ) return null;

    const ext = m.link.split( "?" )[ 0 ].split( "." ).pop()?.toLowerCase() ?? "";

    for( const kind of Object.keys( MATERIAL_INSPECT_LIMITS ) as MaterialFileKind[] ) {

        const mime = MATERIAL_INSPECT_LIMITS[ kind ].mimes[ ext ];
        if( mime ) return { kind, mime };

    }

    return null;

}
