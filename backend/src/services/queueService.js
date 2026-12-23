import crypto from "node:crypto";
import WebhookDelivery from "../models/WebhookDelivery.js";

const LOCK_DURATION = 15 * 60 * 1000;

export async function enqueueDelivery(data) {
    try {
        const delivery = await WebhookDelivery.create({
            deliveryId: data.deliveryId,
            payloadHash: data.payloadHash,
            event: data.event,
            repository: data.repository,
            installationId: data.installationId,
            repositoryId: data.repositoryId,
            commit: data.commit,
            payload: data.payload, priority: data.event === "historical_scan" ? 1 : 0,
            status: "PENDING"
        });

        return {
            accepted: true,
            duplicate: false,
            id: delivery._id
        };

    } catch (error) {
        if (error.code === 11000) {
            return {
                accepted: true,
                duplicate: true
            };
        }

        throw error;
    }
}

export async function claimNextDelivery() {
    const now = new Date();

    return await WebhookDelivery.findOneAndUpdate(
        {
            $expr: {
                $lt: ["$attempts", "$maxAttempts"]
            },
            $or: [
                {
                    status: "PENDING",
                    nextAttemptAt: { $lte: now }
                },
                {
                    status: "PROCESSING",
                    lockedUntil: { $lte: now }
                }
            ]
        },
        {
            $set: {
                status: "PROCESSING",
                lockedUntil: new Date(
                    Date.now() + LOCK_DURATION
                ),
                lockToken: crypto.randomUUID()
            },
            $inc: {
                attempts: 1
            }
        },
        {
            sort: { priority: 1, createdAt: 1 },
            returnDocument: "after"
        }
    );
}

export async function completeDelivery(job, result) {
    const update = await WebhookDelivery.updateOne(
        {
            _id: job._id,
            status: "PROCESSING",
            lockToken: job.lockToken
        },
        {
            $set: {
                status: "COMPLETED",
                result,
                completedAt: new Date(),
                lockedUntil: null,
                lockToken: null,
                lastError: null
            }
        }
    );

    return update.modifiedCount === 1;
}

export async function failDelivery(job) {
    const exhausted = job.attempts >= job.maxAttempts;

    const retryDelay =
        5000 * Math.pow(2, job.attempts - 1);

    const update = await WebhookDelivery.updateOne(
        {
            _id: job._id,
            status: "PROCESSING",
            lockToken: job.lockToken
        },
        {
            $set: {
                status: exhausted ? "FAILED" : "PENDING",
                lastError: "Event processing failed",
                nextAttemptAt: new Date(
                    Date.now() + retryDelay
                ),
                lockedUntil: null,
                lockToken: null
            }
        }
    );

    return update.modifiedCount === 1;
}

export async function recoverExhaustedDeliveries() {
    return await WebhookDelivery.updateMany(
        {
            status: "PROCESSING",
            lockedUntil: { $lte: new Date() },
            $expr: {
                $gte: ["$attempts", "$maxAttempts"]
            }
        },
        {
            $set: {
                status: "FAILED",
                lastError: "Processing lease expired",
                lockedUntil: null,
                lockToken: null
            }
        }
    );
}

export async function renewDeliveryLease(job) {
    const now = new Date();

    const update = await WebhookDelivery.updateOne(
        {
            _id: job._id,
            status: "PROCESSING",
            lockToken: job.lockToken,
            lockedUntil: { $gt: now }
        },
        {
            $set: {
                lockedUntil: new Date(
                    Date.now() + LOCK_DURATION
                )
            }
        }
    );

    return update.modifiedCount === 1;
}
