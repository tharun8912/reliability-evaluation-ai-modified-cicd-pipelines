import express from "express";
import { repositoryScope } from "../services/accessPolicy.js";
import { getUserRepositories } from "../services/userGithubService.js";
import WebhookDelivery from "../models/WebhookDelivery.js";

const router = express.Router();

router.get("/", async (req, res) => {
    try {
        const scope = { ...repositoryScope(await getUserRepositories(req.authSession)), event: { $ne: "historical_scan" } };
        const deliveries = await WebhookDelivery.find(scope)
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
            WebhookDelivery.countDocuments(scope),
            WebhookDelivery.countDocuments({ ...scope, status: "COMPLETED" }),
            WebhookDelivery.countDocuments({ ...scope, status: "PENDING" }),
            WebhookDelivery.countDocuments({ ...scope, status: "PROCESSING" }),
            WebhookDelivery.countDocuments({ ...scope, status: "FAILED" })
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
    } catch (error) {
        if (error.status === 401) return res.status(401).json({error: "Reconnect GitHub"});
        res.status(500).json({
            error: "Unable to retrieve repository monitoring data"
        });
    }
});

export default router;
