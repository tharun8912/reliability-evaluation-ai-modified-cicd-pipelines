import express from "express";
import crypto from "node:crypto";
import mongoose from "mongoose";
import { rateLimit } from "express-rate-limit";
import WebhookDelivery from "../models/WebhookDelivery.js";
import ConnectedRepository from "../models/ConnectedRepository.js";
import { enqueueDelivery } from "../services/queueService.js";
import {
    getUserRepositories,
    userGitHubClient
} from "../services/userGithubService.js";
import { findAuthorizedRepository } from "../services/accessPolicy.js";
const router = express.Router();
const limiter = rateLimit({
    windowMs: 60000,
    limit: 3,
    keyGenerator: req => String(req.authSession.user.id)
});
async function authorize(req, input) {
    return findAuthorizedRepository(
        await getUserRepositories(req.authSession),
        Number(input?.installationId),
        Number(input?.repositoryId)
    );
}
router.get("/", async (req, res) => {
    try {
        const selected = await authorize(req, req.query);
        if (!selected) {
            return res.status(403).json({
                error: "Repository access denied."
            });
        }
        const records = await WebhookDelivery.find({
            installationId: selected.installationId,
            repositoryId: selected.id,
            event: "historical_scan"
        })
        .select("commit status result completedAt createdAt payload.sourceCommitDate")
        .sort({ createdAt: -1 })
        .limit(30)
        .lean();
        const history = records.map(record => {
            const scores = (record.result?.results || [])
                .map(workflow => workflow.modifiedScore)
                .filter(Number.isFinite);
            return {
                commit: record.commit,
                commitDate: record.payload?.sourceCommitDate || null,
                status: record.status,
                decision: record.result?.decision || null,
                resultStatus: record.result?.status || null,
                score: scores.length ? Math.min(...scores) : null,
                evaluatedAt: record.completedAt || null
            };
        });
        history.sort((a, b) =>
            new Date(a.commitDate || 0) - new Date(b.commitDate || 0)
        );
        res.json({ history });
    } catch (error) {
        res.status(502).json({
            error: "Unable to retrieve historical scans."
        });
    }
});
router.post("/", limiter, async (req, res) => {
    try {
        const selected = await authorize(req, req.body);
        if (!selected?.canConnect) {
            return res.status(403).json({
                error: "Repository administrator access required."
            });
        }
        const scope = {
            installationId: selected.installationId,
            repositoryId: selected.id
        };
        if (!await ConnectedRepository.exists({
            ...scope,
            active: true
        })) {
            return res.status(409).json({
                error: "Connect the repository first."
            });
        }
        const github = userGitHubClient(req.authSession);
        const [owner, repo] = selected.name.split("/");
        const { data: metadata } = await github.rest.repos.get({
            owner, repo
        });
        if (metadata.id !== selected.id ||
            metadata.permissions?.admin !== true) {
            return res.status(403).json({
                error: "Repository authorization changed."
            });
        }
        const { data: commits } = await github.rest.repos.listCommits({
            owner,
            repo,
            sha: metadata.default_branch,
            per_page: 10
        });
        let queued = 0;
        let duplicates = 0;
        for (const commit of [...commits].reverse()) {
            if (!/^[a-f0-9]{40}$/i.test(commit.sha || "")) continue;
            const sessionExists = await mongoose.model("AuthRecord").exists({
                _id: req.authSession._id,
                kind: "session",
                expiresAt: { $gt: new Date() }
            });
            if (!sessionExists || res.destroyed) {
                return res.status(401).json({
                    error: "Session expired."
                });
            }
            const payloadHash = crypto.createHash("sha256")
                .update(JSON.stringify([
                    "historical_scan",
                    scope.installationId,
                    scope.repositoryId,
                    commit.sha
                ]))
                .digest("hex");
            const result = await enqueueDelivery({
                deliveryId: crypto.randomUUID(),
                payloadHash,
                event: "historical_scan",
                repository: selected.name,
                ...scope,
                commit: commit.sha,
                payload: {
                    repository: {
                        id: selected.id,
                        full_name: selected.name,
                        default_branch: metadata.default_branch
                    },
                    installation: {
                        id: selected.installationId
                    },
                    ref: `refs/heads/${metadata.default_branch}`,
                    after: commit.sha,
                    deleted: false,
                    sourceCommitDate: commit.commit?.committer?.date || null
                }
            });
            if (result.duplicate) duplicates++;
            else queued++;
        }
        res.json({
            requested: commits.length,
            queued,
            duplicates
        });
    } catch (error) {
        console.error("Historical scan request failed");
        res.status(502).json({
            error: "Unable to queue historical scans."
        });
    }
});
export default router;
