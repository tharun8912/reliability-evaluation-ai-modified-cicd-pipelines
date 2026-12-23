import express from "express";
import { callEngine } from "../services/engineService.js";
import { saveEvaluationReport } from "../services/reportService.js";

const router = express.Router();

function forward(method, path, reportType = null) {
    return async (req, res, next) => {
        try {
            const result = await callEngine(
                method,
                path,
                method === "POST" ? req.body : undefined
            );

            if (reportType) {
                try {
                    const report = await saveEvaluationReport(
                        reportType,
                        result,
                        req.authSession.user.id
                    );

                    return res.json({
                        ...result,
                        report_id: report._id,
                        persisted: true
                    });
                } catch (error) {
                    console.error("Report storage failed");

                    return res.json({
                        ...result,
                        persisted: false
                    });
                }
            }

            res.json(result);
        } catch (error) {
            next(error);
        }
    };
}

router.get("/health", forward("GET", "/health"));

router.post("/evaluate",
    forward("POST", "/evaluate", "evaluation"));

router.post("/compare",
    forward("POST", "/compare", "comparison"));

router.get("/ai/status",
    forward("GET", "/ai/status"));

router.post("/ai/generate",
    forward("POST", "/ai/generate", "generation"));

router.post("/ai/correct",
    forward("POST", "/ai/correct", "correction"));

router.post("/validate/actionlint",
    forward("POST", "/validate/actionlint"));

router.post("/execution/test", (req, res, next) => {
    if (process.env.ALLOW_CONTROLLED_EXECUTION !== "true" ||
        String(req.authSession.user.id) !== process.env.GITHUB_AUTH_OWNER_ID) {
        return res.status(503).json({ error: "Controlled execution is disabled in this mode" });
    }
    return fetch(process.env.RUNTIME_URL + "/execution/test", {
        method: "POST",
        signal: AbortSignal.timeout(65000)
    })
        .then(async response => {
            res.status(response.status).json(await response.json());
        })
        .catch(next);
});

router.post("/simulate", async (req, res, next) => {
    try {
        const { original, modified } = req.body || {};
        if (
            typeof original !== "string" ||
            typeof modified !== "string" ||
            !original.trim() ||
            !modified.trim()
        ) {
            return res.status(400).json({
                error: "Original and modified workflows are required."
            });
        }
        const startedAt = Date.now();
        const result = await callEngine(
            "POST",
            "/compare",
            { original, modified }
        );
        res.json({
            ...result,
            simulation: {
                mode: "WHAT_IF",
                persisted: false,
                githubModified: false,
                runtimeVerified: false,
                durationMs: Date.now() - startedAt
            }
        });
    } catch (error) {
        next(error);
    }
});
export default router;
