import express from "express";
import { callEngine } from "../services/engineService.js";

const router = express.Router();

function forward(method, path) {
    return async (req, res, next) => {
        try {
            const result = await callEngine(
                method,
                path,
                method === "POST" ? req.body : undefined
            );

            res.json(result);
        } catch (error) {
            next(error);
        }
    };
}

router.get("/health", forward("GET", "/health"));

router.post("/evaluate", forward("POST", "/evaluate"));

router.post("/compare", forward("POST", "/compare"));

router.get("/ai/status", forward("GET", "/ai/status"));

router.post("/ai/generate", forward("POST", "/ai/generate"));

router.post("/ai/correct", forward("POST", "/ai/correct"));

router.post(
    "/validate/actionlint",
    forward("POST", "/validate/actionlint")
);

router.post(
    "/execution/test",
    forward("POST", "/execution/test")
);

export default router;
