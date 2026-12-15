import "server-only";

import { createHash } from "node:crypto";
import { deriveSecret, signPayload, verifyPayload } from "@/lib/security/signed-token";
import { APPROVAL_TTL_MS } from "./relevance/config";
import type { PhaseDraft } from "./types";

export type ApprovalKind = "phase_draft" | "transition";

export interface ApprovalSubject {
    projectId: string;
    userId: string;
    kind: ApprovalKind;
    /** `subjectHash` of what was approved */
    subjectHash: string;
}

interface ApprovalPayload extends ApprovalSubject { exp: number }

const secret = () => deriveSecret( "grinote:phase-approval:v1" );

const normalizeDraft = ( d: Partial<PhaseDraft> ) => [ d.title?.trim() ?? "", d.objective?.trim() ?? "", d.description?.trim() ?? "", d.completion_criteria?.trim() ?? "" ];

const sha = ( value: unknown ) => createHash( "sha256" ).update( JSON.stringify( value ) ).digest( "hex" );

/** op: "add" | "edit:<phaseId>" | "initial:<index>" */
export function draftSubjectHash( op: string, draft: Partial<PhaseDraft> ): string {
    return sha( [ "draft", op, normalizeDraft( draft ) ] );
}

export function transitionSubjectHash( phaseId: string, choice: unknown, reflection: unknown ): string {
    return sha( [ "transition", phaseId, choice, reflection ] );
}

export function signApproval( subject: ApprovalSubject, now: number = Date.now() ): string {
    return signPayload<ApprovalPayload>( { ...subject, exp: now + APPROVAL_TTL_MS }, secret() );
}

export function verifyApproval( token: unknown, subject: ApprovalSubject, now: number = Date.now() ): boolean {
    const checked = verifyPayload<ApprovalPayload>( token, secret(), now );
    if( !checked.ok ) return false;
    const p = checked.payload;
    return p.projectId === subject.projectId && p.userId === subject.userId && p.kind === subject.kind && p.subjectHash === subject.subjectHash;
}
