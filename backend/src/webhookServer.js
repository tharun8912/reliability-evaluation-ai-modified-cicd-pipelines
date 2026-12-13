import express from "express";
import dotenv from "dotenv";
import crypto from "node:crypto";

import {
    processGithubEvent
} from "./services/githubEventService.js";

import {
    claimDelivery,
    completeDelivery,
    releaseDelivery
} from "./services/deliveryService.js";

dotenv.config();

const app = express();
const PORT = 5001;
const SECRET = process.env.GITHUB_WEBHOOK_SECRET;

app.disable("x-powered-by");

if (!SECRET) {
    throw new Error("Webhook secret missing");
}

app.get("/health", (req, res) => {
    res.json({
        status: "healthy",
        service: "PipeTrust AI Webhook"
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

        if (!payload || typeof payload !== "object") {
            return res.status(400).json({
                error: "Invalid payload"
            });
        }

        const event = req.get("x-github-event");
        const delivery = req.get("x-github-delivery");

        const claim = claimDelivery(delivery);

        if (claim === "INVALID") {
            return res.status(400).json({
                error: "Invalid delivery ID"
            });
        }

        if (claim === "DUPLICATE") {
            return res.status(200).json({
                received: true,
                duplicate: true
            });
        }

        if (claim !== "ACCEPTED") {
            return res.status(503).json({
                error: "Delivery capacity reached"
            });
        }

        res.status(200).json({
            received: true,
            event
        });

        try {
            const result = await processGithubEvent(
                event,
                payload
            );

            completeDelivery(delivery);

            console.log("Delivery:", delivery);
            console.log("Event:", event);
            console.log("Processing:", result.status);

        } catch {
            releaseDelivery(delivery);
            console.error("Event processing failed:", delivery);
        }
    }
);

app.listen(PORT, "127.0.0.1", () => {
    console.log(
        `PipeTrust AI Webhook running on port ${PORT}`
    );
});
