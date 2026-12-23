import mongoose from "mongoose";

const webhookDeliverySchema = new mongoose.Schema(
    {
        deliveryId: {
            type: String,
            required: true,
            unique: true
        },
        payloadHash: {
            type: String,
            required: true,
            unique: true
        },
        event: {
            type: String,
            required: true,
            enum: ["push", "pull_request", "initial_scan", "historical_scan"]
        },
        priority: { type: Number, default: 0 }, installationId: { type: Number },
        repositoryId: { type: Number },
        repository: {
            type: String,
            required: true
        },
        commit: {
            type: String,
            required: true
        },
        payload: {
            type: mongoose.Schema.Types.Mixed,
            required: true
        },
        status: {
            type: String,
            enum: [
                "PENDING",
                "PROCESSING",
                "COMPLETED",
                "FAILED"
            ],
            default: "PENDING"
        },
        attempts: {
            type: Number,
            default: 0
        },
        maxAttempts: {
            type: Number,
            default: 3
        },
        nextAttemptAt: {
            type: Date,
            default: Date.now
        },
        lockedUntil: {
            type: Date,
            default: null
        },
        lockToken: {
            type: String,
            default: null
        },
        completedAt: {
            type: Date,
            default: null
        },
        lastError: {
            type: String,
            default: null
        },
        result: {
            type: mongoose.Schema.Types.Mixed,
            default: null
        }
    },
    {
        timestamps: true
    }
);

webhookDeliverySchema.index({
    status: 1,
    nextAttemptAt: 1
});

webhookDeliverySchema.index({
    status: 1,
    lockedUntil: 1
});

webhookDeliverySchema.index({ installationId: 1, repositoryId: 1, createdAt: -1 });

export default mongoose.model(
    "WebhookDelivery",
    webhookDeliverySchema
);
