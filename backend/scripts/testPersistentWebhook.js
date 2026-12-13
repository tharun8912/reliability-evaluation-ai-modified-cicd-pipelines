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

const delivery = crypto.randomUUID();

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
    },
    test_nonce: delivery
});

const signature = "sha256=" +
    crypto.createHmac(
        "sha256",
        process.env.GITHUB_WEBHOOK_SECRET
    )
    .update(payload)
    .digest("hex");

async function send(id) {
    const response = await fetch(
        "http://127.0.0.1:5001/webhook/github",
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-Hub-Signature-256": signature,
                "X-GitHub-Event": "push",
                "X-GitHub-Delivery": id
            },
            body: payload
        }
    );

    assert.equal(response.status, 200);

    return await response.json();
}

const first = await send(delivery);

assert.equal(first.queued, true);
console.log("Persistent queue insertion: PASS");

const duplicate = await send(delivery);

assert.equal(duplicate.duplicate, true);
console.log("Duplicate delivery protection: PASS");

const replay = await send(crypto.randomUUID());

assert.equal(replay.duplicate, true);
console.log("Duplicate payload protection: PASS");

console.log("Delivery ID:", delivery);
console.log("All 3 webhook queue tests passed.");
