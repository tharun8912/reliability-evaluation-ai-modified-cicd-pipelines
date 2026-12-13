import crypto from "node:crypto";
import dotenv from "dotenv";

dotenv.config();

const secret = process.env.GITHUB_WEBHOOK_SECRET;

if (!secret) {
    throw new Error("Webhook secret missing");
}

const payload = JSON.stringify({
    zen: "PipeTrust AI webhook test",
    repository: {
        full_name: "tharun8912/reliability-evaluation-ai-modified-cicd-pipelines"
    }
});

const signature = "sha256=" +
    crypto.createHmac("sha256", secret)
        .update(payload)
        .digest("hex");

const response = await fetch(
    "http://127.0.0.1:5001/webhook/github",
    {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-Hub-Signature-256": signature,
            "X-GitHub-Event": "ping",
            "X-GitHub-Delivery": crypto.randomUUID()
        },
        body: payload
    }
);

console.log("HTTP Status:", response.status);
console.log("Response:", await response.json());

if (response.status !== 200) {
    process.exitCode = 1;
}
