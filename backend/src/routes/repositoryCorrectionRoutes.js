import { authenticatedActionLookup } from "../services/actionPinningService.js";
import { createHash as hashProposal } from "node:crypto";
import { pinOfficialActions, sameActionReferences } from "../services/actionPinningService.js";
import express from "express";
import mongoose from "mongoose";
import { rateLimit } from "express-rate-limit";
import WebhookDelivery from "../models/WebhookDelivery.js";
import RepositoryCorrection from "../models/RepositoryCorrection.js";
import { callEngine } from "../services/engineService.js";
import { getUserRepositories, userGitHubClient } from "../services/userGithubService.js";
import { findAuthorizedRepository } from "../services/accessPolicy.js";
import { correctionIdentity, validWorkflowText, MAX_WORKFLOW_BYTES, compareValidatedCorrection } from "../services/repositoryCorrectionPolicy.js";

const router = express.Router();
const limiter = rateLimit({
    windowMs: 600000, limit: 4,
    keyGenerator: req => String(req.authSession.user.id),
    standardHeaders: true, legacyHeaders: false,
    message: { error: "AI correction rate limit reached. Try again in a few minutes." }
});
let activeCorrection = false;

async function authorize(req, input) {
    const identity = correctionIdentity(input);
    if (!identity) return { status: 400, error: "Select a valid scanned workflow." };
    const repositories = await getUserRepositories(req.authSession);
    const selected = findAuthorizedRepository(repositories, identity.installationId, identity.repositoryId);
    if (!selected) return { status: 403, error: "Repository not authorized." };
    const snapshot = await WebhookDelivery.findOne({
        installationId: identity.installationId,
        repositoryId: identity.repositoryId,
        commit: identity.commit,
        event: { $in: ["initial_scan", "push"] },
        status: "COMPLETED",
        "result.results": { $elemMatch: { path: identity.path, change: "SNAPSHOT" } }
    }).select("_id").lean();
    if (!snapshot) return { status: 409, error: "Scan this default-branch workflow before generating a correction." };
    return {
        identity, selected,
        scope: { ownerId: req.authSession.user.id, ...identity }
    };
}
const parsedQuery = q => ({
    installationId: Number(q.installationId),
    repositoryId: Number(q.repositoryId),
    commit: q.commit,
    path: q.path
});

function sendError(res, error) {
        if (error?.code === "ACTION_SHA_RESOLUTION_FAILED") {
            return res.status(503).json({
                error: "GitHub action SHA resolution unavailable. Sign in again or retry later."
            });
        }
    const status = error?.status;
    if (status === 401) return res.status(401).json({ error: "Reconnect GitHub and try again." });
    if (status === 403 || status === 404) return res.status(403).json({ error: "Workflow access is unavailable." });
    if (error?.code === "ECONNABORTED" || error?.name === "TimeoutError" || error?.code === "ERR_CANCELED") {
        return res.status(504).json({ error: "AI correction timed out. Try again when the engine is ready." });
    }
    // Do not log upstream responses, YAML, GitHub tokens, or model output.
    console.error("Repository correction request failed");
    return res.status(502).json({ error: "Correction failed. Check Ollama, the evaluation engine and GitHub access." });
}

// Read a user's own saved comparison, scoped to the exact repository/path/commit.
router.get("/", async (req,res) => {
    try {
        const access = await authorize(req, parsedQuery(req.query));
        if (access.error) return res.status(access.status).json({ error: access.error });
        const report = await RepositoryCorrection.findOne(access.scope)
            .select("originalScore modifiedScore scoreDifference originalGate modifiedGate outcome model changed updatedAt -_id").lean();
        res.json({ report: report || null });
    } catch (error) {
        return sendError(res,error);
    }
});

router.post("/", limiter, async (req,res) => {
    if (activeCorrection) return res.status(429).json({ error: "The local AI model is processing another correction. Try again shortly." });
    activeCorrection = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 340000);
    const close = () => { if (!res.writableEnded) controller.abort(); };
    res.on("close", close);
    try {
        const access = await authorize(req,req.body);
        if (access.error) return res.status(access.status).json({ error: access.error });
        const { identity, selected, scope } = access;
        const [owner, repo] = selected.name.split("/");
        const github = userGitHubClient(req.authSession);
        const { data: metadata } = await github.rest.repos.get({ owner, repo });
        if (metadata.id !== identity.repositoryId) return res.status(403).json({ error: "Repository identity changed." });
        const { data: source } = await github.rest.repos.getContent({
            owner, repo, path: identity.path, ref: identity.commit
        });
        if (source.type !== "file" || source.encoding !== "base64" ||
            !Number.isFinite(source.size) || source.size > MAX_WORKFLOW_BYTES ||
            typeof source.content !== "string" || source.path !== identity.path) {
            return res.status(422).json({ error: "Unsupported workflow file or size." });
        }
        const original = Buffer.from(source.content,"base64").toString("utf8");
        if (!validWorkflowText(original)) return res.status(422).json({ error: "Invalid workflow content." });
        const call = (method,path,data,timeout = 30000) =>
            callEngine(method,path,data,{ timeout, signal: controller.signal });

        const [before, lintBefore] = await Promise.all([
    call("POST", "/evaluate", { workflow: original }),
    call("POST", "/validate/actionlint", { workflow: original })
]);
let modified = original;
let proposal = { model: "No validated improvement" };
let assessment = compareValidatedCorrection(
    before, before, lintBefore, lintBefore, false
);
const rank = {
    FAIL: 0,
    INCONCLUSIVE: 1,
    PASS: 2
};
async function evaluateCandidate(candidate) {
    const [evaluation, lint] = await Promise.all([
        call("POST", "/evaluate", { workflow: candidate }),
        call("POST", "/validate/actionlint", { workflow: candidate })
    ]);
    return compareValidatedCorrection(
        before,
        evaluation,
        lintBefore,
        lint,
        original !== candidate
    );
}
const repaired = await pinOfficialActions(original, controller.signal, authenticatedActionLookup(github));
if (repaired.changes.length > 0) {
    const candidate = await evaluateCandidate(
        repaired.workflow
    );
    if (
        rank[candidate.modifiedGate] >= rank[assessment.modifiedGate] &&
        candidate.modifiedScore >= assessment.modifiedScore
    ) {
        modified = repaired.workflow;
        assessment = candidate;
        proposal = {
            model: "Rule-based verified GitHub SHA pinning"
        };
    }
}
if (assessment.modifiedGate !== "PASS") {
    try {
        const ai = await call(
            "GET", "/ai/status", undefined, 10000
        );
        if (String(ai?.provider).toLowerCase() === "ollama") {
            const generated = await call(
                "POST",
                "/ai/correct",
                { workflow: modified },
                240000
            );
            const candidate = generated?.corrected_workflow;
            if (
                validWorkflowText(candidate) &&
                sameActionReferences(modified, candidate)
            ) {
                const evaluated = await evaluateCandidate(
                    candidate
                );
                const improved =
                    rank[evaluated.modifiedGate] >
                    rank[assessment.modifiedGate] ||
                    evaluated.modifiedScore >
                    assessment.modifiedScore;
                if (
                    improved &&
                    rank[evaluated.modifiedGate] >=
                    rank[assessment.modifiedGate] &&
                    evaluated.modifiedScore >=
                    assessment.modifiedScore
                ) {
                    modified = candidate;
                    assessment = evaluated;
                    proposal = {
                        model: repaired.changes.length
                            ? `Hybrid repair + ${generated.model || "Ollama"}`
                            : generated.model || "Ollama"
                    };
                }
            }
        }
    } catch {
        console.warn("AI fallback did not produce a validated improvement");
    }
}
if (modified === original && assessment.modifiedGate === "PASS") {
    proposal = {
        model: "Original workflow already passes policy"
    };
}
controller.signal.throwIfAborted();

        // Recheck access and live session after the potentially long AI call.
        const sessionExists = await mongoose.model("AuthRecord").exists({
            _id: req.authSession._id, kind: "session", expiresAt: { $gt: new Date() }
        });
        if (!sessionExists) return res.status(401).json({ error: "Session expired. Sign in again." });
        const authorized = findAuthorizedRepository(await getUserRepositories(req.authSession),
            identity.installationId,identity.repositoryId);
        if (!authorized || authorized.name !== selected.name) return res.status(403).json({ error: "Repository access changed." });
        controller.signal.throwIfAborted();

        const { originalFailures, modifiedFailures, ...scores } = assessment;
        const model = typeof proposal.model === "string" ? proposal.model.slice(0,100) : null;
        const saved = await RepositoryCorrection.findOneAndUpdate(scope,
            { $set: { ...scores, model, proposalHash: hashProposal("sha256").update(modified, "utf8").digest("hex") }, $setOnInsert: scope },
            { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true });
        res.json({
            report: { ...scores, model, updatedAt: saved.updatedAt },
            originalWorkflow: original, proposedWorkflow: modified,
            originalFailures, modifiedFailures,
            changed: scores.changed, runtimeVerified: false
        });
    } catch (error) {
        if (!res.destroyed) return sendError(res,error);
    } finally {
        clearTimeout(timer);
        res.off("close",close);
        activeCorrection = false;
    }
});
export default router;
