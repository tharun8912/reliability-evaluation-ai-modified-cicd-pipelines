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
                        result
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

router.post("/execution/test",
    forward("POST", "/execution/test"));

export default router;
