import crypto from "node:crypto";
import dotenv from "dotenv";
import assert from "node:assert/strict";
import { createGitHubClient } from "../src/services/githubService.js";

dotenv.config();

const github = createGitHubClient();

const owner = process.env.GITHUB_OWNER;
const repo = process.env.GITHUB_REPO;

const { data: repository } = await github.rest.repos.get({
    owner,
    repo
});

const { data: commit } = await github.rest.repos.getCommit({
    owner,
    repo,
    ref: repository.default_branch
});

const payload = JSON.stringify({
    ref: `refs/heads/${repository.default_branch}`,
    after: commit.sha,
    deleted: false,
    repository: {
        full_name: `${owner}/${repo}`,
        default_branch: repository.default_branch
    },
    installation: {
        id: Number(process.env.GITHUB_INSTALLATION_ID)
    }
});

const signature = "sha256=" +
    crypto.createHmac(
        "sha256",
        process.env.GITHUB_WEBHOOK_SECRET
    )
    .update(payload)
    .digest("hex");

const delivery = crypto.randomUUID();

console.log("Repository:", `${owner}/${repo}`);
console.log("Commit:", commit.sha);
console.log("Delivery:", delivery);

const response = await fetch(
    "http://127.0.0.1:5001/webhook/github",
    {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-Hub-Signature-256": signature,
            "X-GitHub-Event": "push",
            "X-GitHub-Delivery": delivery
        },
        body: payload
    }
);

console.log("HTTP Status:", response.status);
console.log("Response:", await response.json());

assert.equal(response.status, 200);

console.log("Push event accepted.");
console.log("Check webhook server logs for evaluation results.");
