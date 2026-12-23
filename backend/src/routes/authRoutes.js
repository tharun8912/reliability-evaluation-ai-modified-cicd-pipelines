import autoScanRoutes from "./autoScanRoutes.js";
import express from "express";
import { rateLimit } from "express-rate-limit";
import mongoose from "mongoose";
import crypto from "node:crypto";
import { Octokit } from "@octokit/rest";
import WebhookDelivery from "../models/WebhookDelivery.js";
import ConnectedRepository from "../models/ConnectedRepository.js";
import { enqueueDelivery } from "../services/queueService.js";
import {
    getUserRepositories, userGitHubClient
} from "../services/userGithubService.js";
import { encryptUserToken } from "../services/tokenCrypto.js";
import { validId, userCanSignIn, findAuthorizedRepository, repositoryScope } from "../services/accessPolicy.js";
const router = express.Router();
const AuthRecord = mongoose.model("AuthRecord", new mongoose.Schema({
    _id: String,
    kind: String,
    verifier: String,
    user: mongoose.Schema.Types.Mixed,
    encryptedToken: String,
    expiresAt: { type: Date, index: { expires: 0 } }
}));
const randomToken = () => crypto.randomBytes(32).toString("hex");
const hash = value => crypto
    .createHash("sha256")
    .update(value)
    .digest("hex");
const cookieOptions = () => ({
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.GITHUB_CALLBACK_URL?.startsWith("https:") || false,
    path: "/"
});
function getCookie(req, name) {
    const item = (req.headers.cookie || "")
        .split(";")
        .map(value => value.trim())
        .find(value => value.startsWith(name + "="));
    const value = item?.slice(name.length + 1);
    return /^[a-f0-9]{64}$/.test(value || "") ? value : null;
}
export async function requireSession(req, res, next) {
    res.set("Cache-Control", "no-store");
    const token = getCookie(req, "pipetrust_session");
    if (!token) {
        return res.status(401).json({ error: "Sign in required" });
    }
    const session = await AuthRecord.findOne({
        _id: hash(token),
        kind: "session",
        expiresAt: { $gt: new Date() }
    }).lean();
    if (!session || !session.encryptedToken || !userCanSignIn(session.user?.id)) {
        return res.status(401).json({ error: "Session expired" });
    }
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method) &&
        (!process.env.FRONTEND_URL || req.get("origin") !== process.env.FRONTEND_URL)) {
        return res.status(403).json({ error: "Invalid request origin" });
    }
    req.authSession = session;
    next();
}
router.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
});
router.get("/github/start", async (req, res) => {
    const state = randomToken();
    const verifier = randomToken();
    await AuthRecord.create({
        _id: hash(state),
        kind: "oauth",
        verifier,
        expiresAt: new Date(Date.now() + 600000)
    });
    res.cookie("pipetrust_state", state, {
        ...cookieOptions(),
        maxAge: 600000
    });
    const params = new URLSearchParams({
        client_id: process.env.GITHUB_CLIENT_ID,
        redirect_uri: process.env.GITHUB_CALLBACK_URL,
        state,
        code_challenge: crypto.createHash("sha256")
            .update(verifier).digest("base64url"),
        code_challenge_method: "S256",
        prompt: "select_account"
    });
    res.redirect("https://github.com/login/oauth/authorize?" + params);
});
router.get("/github/callback", async (req, res) => {
    try {
        const { code, state } = req.query;
        if (typeof code !== "string" ||
            typeof state !== "string" ||
            state !== getCookie(req, "pipetrust_state")) {
            return res.redirect("/?auth=failed");
        }
        const pending = await AuthRecord.findOneAndDelete({
            _id: hash(state),
            kind: "oauth",
            expiresAt: { $gt: new Date() }
        });
        res.clearCookie("pipetrust_state", cookieOptions());
        if (!pending) {
            return res.redirect("/?auth=failed");
        }
        const response = await fetch(
            "https://github.com/login/oauth/access_token",
            {
                method: "POST",
                headers: {
                    Accept: "application/json",
                    "Content-Type": "application/x-www-form-urlencoded"
                },
                body: new URLSearchParams({
                    client_id: process.env.GITHUB_CLIENT_ID,
                    client_secret: process.env.GITHUB_CLIENT_SECRET,
                    redirect_uri: process.env.GITHUB_CALLBACK_URL,
                    code,
                    code_verifier: pending.verifier
                }),
                signal: AbortSignal.timeout(20000)
            }
        );
        const token = await response.json();
        if (!response.ok || !token.access_token) {
            return res.redirect("/?auth=failed");
        }
        const github = new Octokit({ auth: token.access_token });
        const { data: user } = await github.rest.users.getAuthenticated();
        if (!userCanSignIn(user.id)) {
            return res.redirect("/?auth=denied");
        }

        // Users without an installation can still sign in and install the app.
        const duration = Number.isFinite(token.expires_in)
            ? Math.min(28800000, token.expires_in * 1000 - 30000)
            : 28800000;
        if (duration <= 0) return res.redirect("/?auth=failed");
        const sessionToken = randomToken();
        await AuthRecord.create({
            _id: hash(sessionToken),
            kind: "session",
            user: {
                id: user.id,
                login: user.login,
                name: user.name
            },
            encryptedToken: encryptUserToken(token.access_token),
            expiresAt: new Date(Date.now() + duration)
        });
        res.cookie("pipetrust_session", sessionToken, {
            ...cookieOptions(),
            maxAge: duration
        });
        res.redirect("/");
    } catch {
        console.error("GitHub authentication failed");
        res.redirect("/?auth=failed");
    }
});
function githubError(res, error) {
    console.error("Repository access or request failed");
    return res.status(error.status === 401 ? 401 : error.status === 403 ? 403 : 502)
        .json({ error: error.status === 401 ? "Reconnect GitHub" : "Unable to access GitHub repositories" });
}

router.get("/me", requireSession, async (req, res) => {
    try {
        const repositories = await getUserRepositories(req.authSession);
        const connected = await ConnectedRepository.find({
            ...repositoryScope(repositories), active: true
        }).select("installationId repositoryId").lean();
        const active = new Set(connected.map(r => `${r.installationId}:${r.repositoryId}`));
        res.json({
            user: req.authSession.user,
            repositories: repositories.map(r => ({
                ...r, connected: active.has(`${r.installationId}:${r.id}`)
            })),
            installUrl: "https://github.com/apps/pipetrust-ai/installations/new"
        });
    } catch (error) {
        return githubError(res, error);
    }
});

router.get("/repository", requireSession, async (req, res) => {
    try {
        const repositories = await getUserRepositories(req.authSession);
        const selected = findAuthorizedRepository(repositories,
            Number(req.query.installationId), Number(req.query.repositoryId));
        if (!selected) {
            return res.status(403).json({ error: "Repository not authorized" });
        }
        const deliveries = await WebhookDelivery.find({ ...repositoryScope([selected]), event: { $ne: "historical_scan" } })
            .select("event commit status result createdAt completedAt")
            .sort({ createdAt: -1 }).limit(30).lean();
        res.json({ repository: selected, deliveries });
    } catch (error) {
        return githubError(res, error);
    }
});

// Connect an admin-authorized installation/repository and enqueue a read-only initial scan.
const connectLimiter = rateLimit({
    windowMs: 60000, limit: 10,
    keyGenerator: req => String(req.authSession.user.id),
    standardHeaders: true, legacyHeaders: false,
    message: { error: "Scan request limit reached; try again in one minute" }
});

router.post("/connect", requireSession, connectLimiter, async (req, res) => {
    try {
        const { installationId, repositoryId } = req.body ?? {};
        if (!validId(installationId) || !validId(repositoryId)) {
            return res.status(400).json({ error: "Invalid repository identity" });
        }
        const repositories = await getUserRepositories(req.authSession);
        const selected = findAuthorizedRepository(repositories, installationId, repositoryId);
        if (!selected?.canConnect) {
            return res.status(403).json({ error: "Repository administrator access required" });
        }
        const github = userGitHubClient(req.authSession);
        const [owner, repo] = selected.name.split("/");
        const { data: metadata } = await github.rest.repos.get({ owner, repo });
        if (metadata.id !== repositoryId) return res.status(403).json({ error: "Repository identity changed" });
        const { data: commit } = await github.rest.repos.getCommit({
            owner, repo, ref: metadata.default_branch
        });
        if (!/^[a-f0-9]{40}$/i.test(commit.sha || "")) {
            return res.status(409).json({ error: "Repository has no valid default-branch commit" });
        }

        await ConnectedRepository.findOneAndUpdate(
            { installationId, repositoryId },
            { $set: {
                name: selected.name, defaultBranch: metadata.default_branch,
                connectedBy: req.authSession.user.id, active: true
            } },
            { upsert: true, new: true, runValidators: true }
        );

        const payloadHash = hash(JSON.stringify(["initial_scan", installationId, repositoryId, commit.sha]));
        const result = await enqueueDelivery({
            deliveryId: crypto.randomUUID(), payloadHash,
            event: "initial_scan", repository: selected.name, repositoryId, installationId,
            commit: commit.sha,
            payload: {
                repository: { id: repositoryId, full_name: selected.name, default_branch: metadata.default_branch },
                installation: { id: installationId },
                ref: `refs/heads/${metadata.default_branch}`,
                after: commit.sha,
                deleted: false
            }
        });
        // An explicitly authorized manual retry can restart exhausted scan jobs.
        if (result.duplicate) {
            await WebhookDelivery.updateOne(
                { payloadHash, installationId, repositoryId, status: "FAILED" },
                { $set: { status: "PENDING", attempts: 0, nextAttemptAt: new Date(), lastError: null } }
            );
        }
        const job = await WebhookDelivery.findOne({ payloadHash, installationId, repositoryId })
            .select("status commit").lean();
        res.status(202).json({ connected: true, scan: job });
    } catch (error) {
        return githubError(res, error);
    }
});

router.post("/logout", requireSession, async (req, res) => {
    await AuthRecord.deleteOne({ _id: req.authSession._id });
    res.clearCookie("pipetrust_session", cookieOptions());
    res.json({ success: true });
});
router.use("/auto-scan", requireSession, autoScanRoutes);
export default router;
