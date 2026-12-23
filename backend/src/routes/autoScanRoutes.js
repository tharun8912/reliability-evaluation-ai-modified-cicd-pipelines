import express from "express";
import mongoose from "mongoose";
import crypto from "node:crypto";
import { rateLimit } from "express-rate-limit";
import ConnectedRepository from "../models/ConnectedRepository.js";
import WebhookDelivery from "../models/WebhookDelivery.js";
import { enqueueDelivery } from "../services/queueService.js";
import {
    getUserRepositories,
    userGitHubClient
} from "../services/userGithubService.js";
import { repositoryScope } from "../services/accessPolicy.js";
const router = express.Router();
const Preference = mongoose.model(
    "AutoScanPreference",
    new mongoose.Schema({
        _id: Number,
        enabled: {
            type: Boolean,
            default: false
        }
    }, {
        timestamps: true
    })
);
const key = r =>
    `${r.installationId}:${r.repositoryId ?? r.id}`;
const limiter = rateLimit({
    windowMs: 60000,
    limit: 12,
    keyGenerator: req => String(req.authSession.user.id),
    standardHeaders: true,
    legacyHeaders: false
});
async function repositoryOverview(session) {
    const repositories = await getUserRepositories(session);
    const scope = repositoryScope(repositories);
    const [connections, deliveries] = await Promise.all([
        ConnectedRepository.find({
            ...scope,
            active: true
        }).select("installationId repositoryId").lean(),
        WebhookDelivery.aggregate([
            { $match: { ...scope, event: { $ne: "historical_scan" } } },
            { $sort: { createdAt: -1 } },
            {
                $group: {
                    _id: {
                        installationId: "$installationId",
                        repositoryId: "$repositoryId"
                    },
                    latest: {
                        $first: {
                            status: "$status",
                            commit: "$commit",
                            result: "$result"
                        }
                    }
                }
            }
        ])
    ]);
    const active = new Set(
        connections.map(key)
    );
    const latest = new Map(
        deliveries.map(d => [key(d._id), d.latest])
    );
    return repositories.map(repo => {
        const connected = active.has(key(repo));
        const delivery = latest.get(key(repo));
        const scores = (delivery?.result?.results || [])
            .map(w => w.modifiedScore)
            .filter(Number.isFinite);
        return {
            ...repo,
            connected,
            needsScan:
                repo.canConnect &&
                (!connected || !delivery),
            scanStatus: delivery?.status || null,
            resultStatus: delivery?.result?.status || null,
            gate: delivery?.result?.decision || null,
            score: scores.length
                ? Math.min(...scores)
                : null,
            commit: delivery?.commit || null
        };
    });
}
async function queueInitial(session, selected) {
    const installationId = selected.installationId;
    const repositoryId = selected.id;
    const [owner, repo] = selected.name.split("/");
    const github = userGitHubClient(session);
    const { data: metadata } = await github.rest.repos.get({
        owner,
        repo
    });
    if (
        metadata.id !== repositoryId ||
        !selected.canConnect ||
        metadata.permissions?.admin === false
    ) {
        throw new Error("Repository access changed");
    }
    const { data: commit } = await github.rest.repos.getCommit({
        owner,
        repo,
        ref: metadata.default_branch
    });
    if (!/^[a-f0-9]{40}$/i.test(commit.sha || "")) {
        throw new Error("No default branch commit");
    }
    await ConnectedRepository.findOneAndUpdate(
        { installationId, repositoryId },
        {
            $set: {
                name: selected.name,
                defaultBranch: metadata.default_branch,
                connectedBy: session.user.id,
                active: true
            }
        },
        {
            upsert: true,
            new: true,
            runValidators: true
        }
    );
    const payloadHash = crypto
        .createHash("sha256")
        .update(JSON.stringify([
            "initial_scan",
            installationId,
            repositoryId,
            commit.sha
        ]))
        .digest("hex");
    return enqueueDelivery({
        deliveryId: crypto.randomUUID(),
        payloadHash,
        event: "initial_scan",
        repository: selected.name,
        installationId,
        repositoryId,
        commit: commit.sha,
        payload: {
            repository: {
                id: repositoryId,
                full_name: selected.name,
                default_branch: metadata.default_branch
            },
            installation: {
                id: installationId
            },
            ref: `refs/heads/${metadata.default_branch}`,
            after: commit.sha,
            deleted: false
        }
    });
}
router.get("/", async (req, res) => {
    try {
        const preference = await Preference.findById(
            req.authSession.user.id
        ).lean();
        const repositories = await repositoryOverview(
            req.authSession
        );
        res.json({
            enabled: preference?.enabled === true,
            repositories
        });
    } catch (error) {
        res.status(error.status === 401 ? 401 : 502)
            .json({
                error: "Unable to discover authorized repositories"
            });
    }
});
router.post("/", limiter, async (req, res) => {
    try {
        const userId = req.authSession.user.id;
        if (typeof req.body?.enabled === "boolean") {
            await Preference.findByIdAndUpdate(
                userId,
                {
                    $set: {
                        enabled: req.body.enabled
                    }
                },
                { upsert: true }
            );
        }
        const preference = await Preference.findById(
            userId
        ).lean();
        if (!preference?.enabled) {
            return res.json({
                enabled: false,
                queued: 0,
                failed: [],
                processed: [],
                nextCursor: null
            });
        }
        const cursor = req.body?.cursor || "";
        if (
            typeof cursor !== "string" ||
            (cursor && !/^\d+:\d+$/.test(cursor))
        ) {
            return res.status(400).json({
                error: "Invalid scan cursor"
            });
        }
        const repositories = await repositoryOverview(
            req.authSession
        );
        const candidates = repositories
            .filter(r => r.needsScan && key(r) > cursor)
            .sort((a,b) =>
                key(a) < key(b) ? -1 :
                key(a) > key(b) ? 1 : 0
            );
        const batch = candidates.slice(0, 8);
        const failed = [];
        const processed = [];
        let queued = 0;
        for (const repo of batch) {
            const current = await Preference.findById(
                userId
            ).lean();
            if (!current?.enabled) {
                return res.json({
                    enabled: false,
                    queued,
                    failed,
                    processed,
                    nextCursor: null
                });
            }
            const sessionExists = await mongoose
                .model("AuthRecord")
                .exists({
                    _id: req.authSession._id,
                    kind: "session",
                    expiresAt: { $gt: new Date() }
                });
            if (!sessionExists) {
                return res.status(401).json({
                    error: "Session expired"
                });
            }
            try {
                const result = await queueInitial(
                    req.authSession,
                    repo
                );
                if (!result.duplicate) queued++;
            } catch (error) {
                if (error.status === 401) {
                    return res.status(401).json({
                        error: "Reconnect GitHub"
                    });
                }
                failed.push({
                    name: repo.name,
                    reason: error.status === 409
                        ? "Repository is empty"
                        : "Unable to queue scan"
                });
            }
            processed.push(key(repo));
        }
        res.json({
            enabled: true,
            queued,
            failed,
            processed,
            nextCursor:
                candidates.length > batch.length && batch.length
                    ? key(batch.at(-1))
                    : null
        });
    } catch (error) {
        res.status(error.status === 401 ? 401 : 502)
            .json({
                error: "Automatic repository onboarding failed"
            });
    }
});
export default router;
