import express from "express";
import mongoose from "mongoose";
import { manualReportScope } from "../services/accessPolicy.js";
import EvaluationReport from "../models/EvaluationReport.js";

const router = express.Router();

router.get("/", async (req, res, next) => {
    try {
        const limit = Math.min(
            Math.max(parseInt(req.query.limit, 10) || 20, 1),
            100
        );

        const page = Math.min(
            Math.max(parseInt(req.query.page, 10) || 1, 1),
            10000
        );

        const filter = manualReportScope(req.authSession.user.id);

        if (req.query.type) {
            const allowed = [
                "evaluation", "comparison",
                "generation", "correction"
            ];

            if (!allowed.includes(req.query.type)) {
                return res.status(400).json({
                    error: "Invalid report type"
                });
            }

            filter.type = req.query.type;
        }

        const reports = await EvaluationReport
            .find(filter)
            .sort({ createdAt: -1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .lean();

        const total = await EvaluationReport.countDocuments(filter);

        res.json({ page, limit, total, reports });
    } catch (error) {
        next(error);
    }
});

router.get("/:id", async (req, res, next) => {
    try {
        if (!mongoose.isObjectIdOrHexString(req.params.id)) {
            return res.status(400).json({
                error: "Invalid report ID"
            });
        }

        const report = await EvaluationReport
            .findOne({ ...manualReportScope(req.authSession.user.id), _id: req.params.id })
            .lean();

        if (!report) {
            return res.status(404).json({
                error: "Report not found"
            });
        }

        res.json(report);
    } catch (error) {
        next(error);
    }
});

router.delete("/:id", async (req, res, next) => {
    try {
        if (!mongoose.isObjectIdOrHexString(req.params.id)) {
            return res.status(400).json({
                error: "Invalid report ID"
            });
        }

        const report = await EvaluationReport
            .findOneAndDelete({ ...manualReportScope(req.authSession.user.id), _id: req.params.id });

        if (!report) {
            return res.status(404).json({
                error: "Report not found"
            });
        }

        res.json({ message: "Report deleted" });
    } catch (error) {
        next(error);
    }
});

export default router;
