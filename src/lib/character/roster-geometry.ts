/**
 * Where the roster pieces and the watermark sit on the 1920×1080 artwork of the Character screen
 * (Figma `Group 10`, `2314:9423`): three bars on the slanted edge of the right-hand panel, one per roster slot.
 * Horizontal values are in vw, vertical ones in dvh, so they follow the panel (`TrapeziumPanel shape="wide"`).
 */

/** Slanted edge of the `wide` panel: where it meets the top of the window, and how far it runs left over the full height (vw). */
export const EDGE_TOP_VW = 64.7;
export const EDGE_SLANT_VW = 12.46;

/** Vertical distance between two pieces (dvh); also how far the watermark moves per slot. */
export const SLOT_STEP_DVH = 23.41;

/**
 * Centre of the first piece (dvh) and how far it sits right of the edge (vw). Negative: the pieces stand just
 * outside the dark panel, on the plum side of the slanted edge (docs/ui-migration.md Q111).
 */
const FIRST_CENTER_DVH = 26.14;
const BAR_OFFSET_VW = -1.5;

/** x of the panel edge at a height (vw). */
export const edgeAt = ( yDvh: number ) => EDGE_TOP_VW - EDGE_SLANT_VW * ( yDvh / 100 );

/** Centre of the piece of a slot (0-based): { x: vw, y: dvh }. */
export function pieceCenter( index: number ) {

    const y = FIRST_CENTER_DVH + SLOT_STEP_DVH * index;
    return { x: edgeAt( y ) + BAR_OFFSET_VW, y };

}

/** How far the watermark moves from slot 1 to a slot (0-based): the same step as the pieces. */
export function watermarkOffset( index: number ) {

    return { x: -EDGE_SLANT_VW * ( SLOT_STEP_DVH / 100 ) * index, y: SLOT_STEP_DVH * index };

}

/** Angle of the edge from vertical, as a CSS value (follows the viewport's aspect ratio like the panel's clip-path). */
export const EDGE_ANGLE = `atan2(${EDGE_SLANT_VW}vw, 100dvh)`;
