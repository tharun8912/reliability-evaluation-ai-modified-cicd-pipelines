import { validId } from "./accessPolicy.js";
import { evaluateQualityGate } from "./qualityGateService.js";

export const MAX_WORKFLOW_BYTES = 100000;
export function correctionIdentity(input) {
    if (!input || !validId(input.installationId) || !validId(input.repositoryId) ||
        typeof input.commit !== "string" || !/^[a-f0-9]{40}$/i.test(input.commit) ||
        typeof input.path !== "string" || input.path.length > 300 ||
        !/^\.github\/workflows\/[a-zA-Z0-9._-]+\.ya?ml$/i.test(input.path)) {
        return null;
    }
    return {
        installationId: input.installationId,
        repositoryId: input.repositoryId,
        commit: input.commit.toLowerCase(),
        path: input.path
    };
}
export function validWorkflowText(value) {
    return typeof value === "string" && !!value.trim() &&
        Buffer.byteLength(value, "utf8") <= MAX_WORKFLOW_BYTES && !value.includes("\0");
}
export function compareValidatedCorrection(original, modified, originalLint, modifiedLint, changed) {
    const a = evaluateQualityGate(original, originalLint);
    const b = evaluateQualityGate(modified, modifiedLint);
    for (const score of [a.score,b.score]) {
        if (!Number.isFinite(score) || score < 0 || score > 100) {
            throw new Error("Engine did not return valid policy scores");
        }
    }
    const scoreDifference = Math.round((b.score - a.score) * 100) / 100;
    return {
        originalScore: a.score,
        modifiedScore: b.score,
        scoreDifference,
        originalGate: a.decision,
        modifiedGate: b.decision,
        outcome: scoreDifference < 0 ? "REGRESSION" : scoreDifference > 0 ? "IMPROVED" : "UNCHANGED",
        changed: Boolean(changed),
        originalFailures: a.failures,
        modifiedFailures: b.failures
    };
}
