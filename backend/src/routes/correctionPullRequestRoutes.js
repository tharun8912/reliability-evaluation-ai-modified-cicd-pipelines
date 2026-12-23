import { authenticatedActionLookup } from "../services/actionPinningService.js";
import express from "express";
import mongoose from "mongoose";
import crypto from "node:crypto";
import { rateLimit } from "express-rate-limit";
import RepositoryCorrection from "../models/RepositoryCorrection.js";
import ConnectedRepository from "../models/ConnectedRepository.js";
import { getUserRepositories, userGitHubClient } from "../services/userGithubService.js";
import { findAuthorizedRepository } from "../services/accessPolicy.js";
import { pinOfficialActions } from "../services/actionPinningService.js";
import { callEngine } from "../services/engineService.js";
import {
    correctionIdentity,
    validWorkflowText,
    compareValidatedCorrection
} from "../services/repositoryCorrectionPolicy.js";
const router = express.Router();
const active = new Set();
const hash = text => crypto.createHash("sha256")
    .update(text, "utf8").digest("hex");
const limiter = rateLimit({
    windowMs: 60000,
    limit: 4,
    keyGenerator: req => String(req.authSession.user.id)
});
function requireCondition(condition, status, message) {
    if (!condition) {
        const error = new Error(message);
        error.publicStatus = status;
        throw error;
    }
}
router.post("/", limiter, async (req, res) => {
    const identity = correctionIdentity(req.body);
    const proposed = req.body?.proposedWorkflow;
    if (!identity || !validWorkflowText(proposed) ||
        req.body?.approved !== true) {
        return res.status(400).json({
            error: "Explicit approval and a valid correction are required."
        });
    }
    const key = `${identity.repositoryId}:${identity.commit}:${identity.path}`;
    if (active.has(key)) {
        return res.status(409).json({
            error: "Correction already processing."
        });
    }
    active.add(key);
    try {
        const session = req.authSession;
        const selected = findAuthorizedRepository(
            await getUserRepositories(session),
            identity.installationId,
            identity.repositoryId
        );
        requireCondition(
            selected?.canConnect, 403,
            "Repository administrator access required."
        );
        requireCondition(await ConnectedRepository.exists({
            installationId: identity.installationId,
            repositoryId: identity.repositoryId,
            active: true
        }), 403, "Repository must be connected.");
        const saved = await RepositoryCorrection.findOne({
            ownerId: session.user.id,
            ...identity,
            proposalHash: hash(proposed),
            changed: true,
            modifiedGate: "PASS",
            scoreDifference: { $gte: 0 },
            model: "Rule-based verified GitHub SHA pinning"
        }).lean();
        requireCondition(
            saved, 409,
            "Generate a new verified SHA-pinning correction."
        );
        const github = userGitHubClient(session);
        const [owner, repo] = selected.name.split("/");
        const args = { owner, repo };
        const { data: metadata } = await github.rest.repos.get(args);
        requireCondition(
            metadata.id === identity.repositoryId &&
            metadata.permissions?.admin === true,
            403, "Repository authorization changed."
        );
        const base = metadata.default_branch;
        async function getHead(branch) {
            const { data } = await github.rest.git.getRef({
                ...args, ref: `heads/${branch}`
            });
            return data.object.sha;
        }
        requireCondition(
            await getHead(base) === identity.commit,
            409, "Default branch changed. Scan again."
        );
        const { data: source } = await github.rest.repos.getContent({
            ...args, path: identity.path, ref: identity.commit
        });
        requireCondition(
            source.type === "file" &&
            source.encoding === "base64" &&
            typeof source.content === "string" &&
            source.size <= 100000 &&
            source.path === identity.path,
            422, "Unsupported workflow."
        );
        const original = Buffer.from(source.content, "base64").toString("utf8");
        requireCondition(
            validWorkflowText(original), 422, "Invalid workflow."
        );
        const pinning = await pinOfficialActions(original, AbortSignal.timeout(60000), authenticatedActionLookup(github, true));
        requireCondition(
            pinning.changes.length > 0 && pinning.workflow === proposed,
            422, "Proposed YAML does not match verified action pinning."
        );
        const evaluate = (path, workflow) => callEngine(
            "POST", path, { workflow }, { timeout: 30000 }
        );
        const [before, after, lintBefore, lintAfter] = await Promise.all([
            evaluate("/evaluate", original),
            evaluate("/evaluate", proposed),
            evaluate("/validate/actionlint", original),
            evaluate("/validate/actionlint", proposed)
        ]);
        const result = compareValidatedCorrection(
            before, after, lintBefore, lintAfter, original !== proposed
        );
        requireCondition(
            result.modifiedGate === "PASS" &&
            result.scoreDifference >= 0 &&
            result.modifiedScore === saved.modifiedScore &&
            result.originalScore === saved.originalScore,
            422, "Correction revalidation failed."
        );
        async function recheckAccess() {
            const live = await mongoose.model("AuthRecord").exists({
                _id: session._id,
                kind: "session",
                expiresAt: { $gt: new Date() }
            });
            const access = findAuthorizedRepository(
                await getUserRepositories(session),
                identity.installationId,
                identity.repositoryId
            );
            requireCondition(
                live && !res.destroyed &&
                access?.canConnect &&
                access.name === selected.name,
                403, "Authorization expired or changed."
            );
            requireCondition(
                await getHead(base) === identity.commit,
                409, "Source commit changed. Scan again."
            );
        }
        await recheckAccess();
        const branch = "pipetrust/fix-" + hash(JSON.stringify([
            identity.commit, identity.path, hash(proposed)
        ])).slice(0, 16);
        requireCondition(
            branch !== base, 409, "Default branch cannot be modified."
        );
        let head;
        try {
            head = await getHead(branch);
        } catch (error) {
            if (error.status !== 404) throw error;
            await github.rest.git.createRef({
                ...args,
                ref: `refs/heads/${branch}`,
                sha: identity.commit
            });
            head = identity.commit;
        }
        if (head === identity.commit) {
            await github.rest.repos.createOrUpdateFileContents({
                ...args,
                path: identity.path,
                message: "fix(ci): apply verified action SHA pinning",
                content: Buffer.from(proposed, "utf8").toString("base64"),
                sha: source.sha,
                branch
            });
            head = await getHead(branch);
        }
        const { data: commit } = await github.rest.repos.getCommit({
            ...args, ref: head
        });
        const { data: file } = await github.rest.repos.getContent({
            ...args, path: identity.path, ref: head
        });
        requireCondition(
            commit.parents?.length === 1 &&
            commit.parents[0].sha === identity.commit &&
            commit.files?.length === 1 &&
            commit.files[0].filename === identity.path &&
            commit.files[0].status === "modified" &&
            file.type === "file" &&
            file.encoding === "base64" &&
            Buffer.from(file.content, "base64").toString("utf8") === proposed,
            409, "Unexpected review branch changes."
        );
        await recheckAccess();
        requireCondition(
            await getHead(branch) === head,
            409, "Review branch changed."
        );
        const { data: existing } = await github.rest.pulls.list({
            ...args,
            state: "open",
            head: `${owner}:${branch}`,
            base
        });
        let pr = existing.find(item => item.head.sha === head);
        if (!pr) {
            const response = await github.rest.pulls.create({
                ...args,
                title: "PipeTrust AI: verified pipeline correction",
                head: branch,
                base,
                body: [
                    "## PipeTrust AI validation",
                    `Workflow: ${identity.path}`,
                    `Original score: ${result.originalScore}/100`,
                    `Modified score: ${result.modifiedScore}/100`,
                    "Quality gate: PASS",
                    "Developer approved the verified correction.",
                    "Runtime verification and manual review required."
                ].join("\n")
            });
            pr = response.data;
        }
        res.json({
            success: true,
            pullRequest: pr.number,
            url: pr.html_url
        });
    } catch (error) {
        if (error.publicStatus) {
            return res.status(error.publicStatus).json({
                error: error.message
            });
        }
        console.error("PR creation failed:", error.status || "unknown");
        res.status(502).json({
            error: "GitHub PR creation failed. Check app permissions and the review branch."
        });
    } finally {
        active.delete(key);
    }
});
export default router;
