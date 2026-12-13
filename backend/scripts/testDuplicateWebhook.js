import crypto from "node:crypto";
import dotenv from "dotenv";
import assert from "node:assert/strict";

dotenv.config();

const secret = process.env.GITHUB_WEBHOOK_SECRET;
const delivery = crypto.randomUUID();

const payload = JSON.stringify({
    zen: "PipeTrust duplicate delivery test"
});

const signature = "sha256=" +
    crypto.createHmac("sha256", secret)
        .update(payload)
        .digest("hex");

async function send() {
    const response = await fetch(
        "http://127.0.0.1:5001/webhook/github",
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-Hub-Signature-256": signature,
                "X-GitHub-Event": "ping",
                "X-GitHub-Delivery": delivery
            },
            body: payload
        }
    );

    assert.equal(response.status, 200);

    return await response.json();
}

const first = await send();

console.log("First request:", first);

assert.equal(first.received, true);
assert.equal(first.duplicate, undefined);

const second = await send();

console.log("Second request:", second);

assert.equal(second.duplicate, true);

console.log("Integrated duplicate protection: PASS");
