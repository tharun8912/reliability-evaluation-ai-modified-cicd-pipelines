import historicalScanRoutes from "./routes/historicalScanRoutes.js";
import correctionPullRequestRoutes from "./routes/correctionPullRequestRoutes.js";
import ConnectedRepository from "./models/ConnectedRepository.js";
import WebhookDelivery from "./models/WebhookDelivery.js";
import authRoutes, { requireSession } from "./routes/authRoutes.js";
import repositoryRoutes from "./routes/repositoryRoutes.js";
import repositoryCorrectionRoutes from "./routes/repositoryCorrectionRoutes.js";
import RepositoryCorrection from "./models/RepositoryCorrection.js";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import dotenv from "dotenv";
import { rateLimit } from "express-rate-limit";

import pipelineRoutes from "./routes/pipelineRoutes.js";
import historyRoutes from "./routes/historyRoutes.js";
import {
    connectDatabase,
    databaseStatus
} from "./config/database.js";

dotenv.config();

const app = express();

const PORT = Number(process.env.PORT || 5000);
const HOST = process.env.HOST || "127.0.0.1";

app.disable("x-powered-by");

app.use(helmet());

app.use(cors({
    origin: process.env.FRONTEND_URL || "http://localhost:5173"
}));

app.use(express.json({ limit: "512kb" }));

app.use(rateLimit({
    windowMs: 60 * 1000,
    limit: 180,
    standardHeaders: true,
    legacyHeaders: false
}));

app.get("/", (req, res) => {
    res.json({
        application: "PipeTrust AI",
        version: "1.0.0",
        status: "running"
    });
});

app.get("/health", (req, res) => {
    res.json({
        status: "healthy",
        service: "node-backend"
    });
});

app.get("/health/database", (req, res) => {
    const status = databaseStatus();

    res.status(status.connected ? 200 : 503).json({
        status: status.connected ? "healthy" : "unavailable",
        ...status
    });
});

app.use("/api/auth", authRoutes);
app.use("/api", requireSession);
app.use("/api", rateLimit({
    windowMs: 60 * 1000,
    limit: 60,
    keyGenerator: req => String(req.authSession.user.id),
    standardHeaders: true,
    legacyHeaders: false
}));
app.use("/api/pipelines", pipelineRoutes);
app.use("/api/repositories", repositoryRoutes);
app.use("/api/repository-corrections", repositoryCorrectionRoutes);
app.use("/api/historical-scans", historicalScanRoutes);
app.use("/api/correction-pull-requests", correctionPullRequestRoutes);
app.use("/api/history", historyRoutes);

app.use((req, res) => {
    res.status(404).json({
        error: "Route not found"
    });
});

app.use((error, req, res, next) => {
    if (error.type === "entity.too.large") {
        return res.status(413).json({
            error: "Request too large"
        });
    }

    if (error.type === "entity.parse.failed") {
        return res.status(400).json({
            error: "Invalid JSON"
        });
    }

    if (error.response) {
        const status = error.response.status;

        return res.status(
            status >= 400 && status < 500 ? status : 502
        ).json({
            error: "Evaluation engine request failed"
        });
    }

    if (error.code === "ECONNABORTED") {
        return res.status(504).json({
            error: "Evaluation engine timeout"
        });
    }

    console.error(error.message);

    res.status(500).json({
        error: "Internal service error"
    });
});

async function startServer() {
    try {
        await connectDatabase();
        await ConnectedRepository.init();
        await WebhookDelivery.init();
        await RepositoryCorrection.init();

        app.listen(PORT, HOST, () => {
            console.log(
                `PipeTrust AI backend running at http://${HOST}:${PORT}`
            );
        });
    } catch (error) {
        console.error("Server startup failed:", error.message);
        process.exit(1);
    }
}

startServer();

