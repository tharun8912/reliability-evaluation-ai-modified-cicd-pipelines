import express from "express";
import WebhookDelivery from "../models/WebhookDelivery.js";

const router = express.Router();

router.get("/", async (req, res) => {
    try {
        const deliveries = await WebhookDelivery.find()
            .select("repository event commit status attempts result createdAt completedAt")
            .sort({ createdAt: -1 })
            .limit(100)
            .lean();

        const [
            total,
            completed,
            pending,
            processing,
            failed
        ] = await Promise.all([
            WebhookDelivery.countDocuments(),
            WebhookDelivery.countDocuments({ status: "COMPLETED" }),
            WebhookDelivery.countDocuments({ status: "PENDING" }),
            WebhookDelivery.countDocuments({ status: "PROCESSING" }),
            WebhookDelivery.countDocuments({ status: "FAILED" })
        ]);

        res.json({
            summary: {
                total,
                completed,
                pending,
                processing,
                failed
            },
            deliveries
        });
    } catch {
        res.status(500).json({
            error: "Unable to retrieve repository monitoring data"
        });
    }
});

export default router;
