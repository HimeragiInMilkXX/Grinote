import { atom } from "jotai";

/** A page (paused-project view, tree in select mode) asks the project sidebar to hide. Use `HideProjectNav`. */
export const projectNavHiddenAtom = atom( false );
