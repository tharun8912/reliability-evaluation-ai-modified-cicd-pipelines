import { authorizeRepository } from "./services/repositoryAuthorization.js";
import express from "express";
import dotenv from "dotenv";
import crypto from "node:crypto";
import mongoose from "mongoose";

import ConnectedRepository from "./models/ConnectedRepository.js";
import { validId } from "./services/accessPolicy.js";
import WebhookDelivery from "./models/WebhookDelivery.js";
import { enqueueDelivery } from "./services/queueService.js";

dotenv.config();

const app = express();
const PORT = Number(process.env.WEBHOOK_PORT || 5001);
const SECRET = process.env.GITHUB_WEBHOOK_SECRET;

app.disable("x-powered-by");

if (
    !SECRET ||
    !process.env.MONGODB_URI
) {
    throw new Error("Required configuration missing");
}

await mongoose.connect(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 5000
});

await WebhookDelivery.init();
await ConnectedRepository.init();

console.log("Webhook connected to MongoDB");

app.get("/health", (req, res) => {
    const connected = mongoose.connection.readyState === 1;

    res.status(connected ? 200 : 503).json({
        status: connected ? "healthy" : "unavailable",
        service: "PipeTrust AI Webhook",
        queue: "MongoDB",
        connected
    });
});

app.post(
    "/webhook/github",
    express.raw({
        type: "application/json",
        limit: "1mb"
    }),
    async (req, res) => {
        const signature = req.get("x-hub-signature-256");

        if (!signature || !Buffer.isBuffer(req.body)) {
            return res.status(401).json({
                error: "Invalid webhook request"
            });
        }

        const expected = "sha256=" +
            crypto.createHmac("sha256", SECRET)
                .update(req.body)
                .digest("hex");

        const received = Buffer.from(signature);
        const calculated = Buffer.from(expected);

        if (
            received.length !== calculated.length ||
            !crypto.timingSafeEqual(received, calculated)
        ) {
            return res.status(401).json({
                error: "Invalid webhook signature"
            });
        }

        let payload;

        try {
            payload = JSON.parse(req.body.toString("utf8"));
        } catch {
            return res.status(400).json({
                error: "Invalid JSON"
            });
        }

        if (
            !payload ||
            typeof payload !== "object" ||
            Array.isArray(payload)
        ) {
            return res.status(400).json({
                error: "Invalid payload"
            });
        }

        const event = req.get("x-github-event");
        const deliveryId = req.get("x-github-delivery");

        if (
            !deliveryId ||
            !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(deliveryId)
        ) {
            return res.status(400).json({
                error: "Invalid delivery ID"
            });
        }

        if (event === "ping") {
            return res.status(200).json({
                received: true,
                event: "ping"
            });
        }

        if (event === "installation" || event === "installation_repositories") {
            const installationId = payload.installation?.id;
            if (!validId(installationId)) return res.status(400).json({ error: "Invalid installation" });

            if (event === "installation" && ["deleted", "suspend"].includes(payload.action)) {
                await ConnectedRepository.updateMany({ installationId }, { $set: { active: false } });
            } else if (event === "installation_repositories" && payload.action === "removed") {
                const ids = (Array.isArray(payload.repositories_removed) ? payload.repositories_removed : [])
                    .map(r => r.id).filter(validId);
                await ConnectedRepository.updateMany({ installationId, repositoryId: { $in: ids } },
                    { $set: { active: false } });
            }
            return res.json({ received: true });
        }

        if (!["push", "pull_request"].includes(event)) {
            return res.status(200).json({
                received: true,
                ignored: true
            });
        }

        const access = await authorizeRepository(payload);
        const repository = access?.repository;

        if (!repository) {
            return res.status(200).json({ received: true, ignored: true, reason: "Repository not connected" });
        }

        let commit;
        let queuedPayload;

        if (event === "pull_request") {
            const pr = payload.pull_request;

            if (
                !["opened", "synchronize", "reopened", "ready_for_review"].includes(payload.action) ||
                pr?.base?.ref !== payload.repository.default_branch ||
                pr?.head?.repo?.full_name !== repository ||
                pr?.base?.repo?.full_name !== repository
            ) {
                return res.status(200).json({
                    received: true,
                    ignored: true
                });
            }

            if (
                !/^[a-f0-9]{40}$/i.test(pr.head.sha || "") ||
                !/^[a-f0-9]{40}$/i.test(pr.base.sha || "")
            ) {
                return res.status(400).json({
                    error: "Invalid PR commit"
                });
            }

            commit = pr.head.sha;

            queuedPayload = {
                action: payload.action,
                number: payload.number,
                pull_request: {
                    base: {
                        sha: pr.base.sha,
                        ref: pr.base.ref,
                        repo: { full_name: repository }
                    },
                    head: {
                        sha: pr.head.sha,
                        repo: { full_name: repository }
                    }
                },
                repository: {
                    id: access.repositoryId,
                    full_name: repository,
                    default_branch: payload.repository.default_branch
                },
                installation: {
                    id: payload.installation.id
                }
            };
        } else {
            if (
                payload.deleted ||
                payload.ref !== `refs/heads/${payload.repository.default_branch}`
            ) {
                return res.status(200).json({
                    received: true,
                    ignored: true
                });
            }

            if (!/^[a-f0-9]{40}$/i.test(payload.after || "")) {
                return res.status(400).json({
                    error: "Invalid commit"
                });
            }

            commit = payload.after;
            queuedPayload = {
                ref: payload.ref,
                after: commit,
                deleted: false,
                repository: {
                    id: access.repositoryId,
                    full_name: repository,
                    default_branch: payload.repository.default_branch
                },
                installation: {
                    id: payload.installation.id
                }
            };
        }

        const payloadHash = crypto
            .createHash("sha256")
            .update(req.body)
            .digest("hex");

        try {
            const result = await enqueueDelivery({
                deliveryId: deliveryId.toLowerCase(),
                payloadHash,
                event,
                repository,
                installationId: access.installationId,
                repositoryId: access.repositoryId,
                commit, payload: queuedPayload
            });

            console.log(
                result.duplicate
                    ? "Duplicate delivery:"
                    : "Queued delivery:",
                deliveryId
            );

            return res.status(200).json({
                received: true,
                event,
                queued: !result.duplicate,
                duplicate: result.duplicate
            });

        } catch {
            console.error("Queue storage failed");

            return res.status(503).json({
                error: "Queue unavailable"
            });
        }
    }
);

app.listen(PORT, process.env.WEBHOOK_HOST || "127.0.0.1", () => {
    console.log(
        `PipeTrust AI Persistent Webhook running on port ${PORT}`
    );
});
