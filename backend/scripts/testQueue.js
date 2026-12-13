import assert from "node:assert/strict";
import crypto from "node:crypto";
import dotenv from "dotenv";
import mongoose from "mongoose";

import WebhookDelivery from "../src/models/WebhookDelivery.js";

import {
    enqueueDelivery,
    claimNextDelivery,
    completeDelivery,
    failDelivery,
    recoverExhaustedDeliveries
} from "../src/services/queueService.js";

dotenv.config();

await mongoose.connect(
    process.env.MONGODB_URI,
    {
        dbName: "pipetrust_queue_test_" +
            crypto.randomUUID().replaceAll("-", "")
    }
);

try {
    await WebhookDelivery.init();

    const data = {
        deliveryId: crypto.randomUUID(),
        payloadHash: crypto.randomBytes(32).toString("hex"),
        event: "push",
        repository: "test/repository",
        commit: "a".repeat(40),
        payload: { test: true }
    };

    const first = await enqueueDelivery(data);

    assert.equal(first.duplicate, false);
    console.log("Persistent event storage: PASS");

    const duplicate = await enqueueDelivery(data);

    assert.equal(duplicate.duplicate, true);
    console.log("Duplicate delivery rejection: PASS");

    const replay = await enqueueDelivery({
        ...data,
        deliveryId: crypto.randomUUID()
    });

    assert.equal(replay.duplicate, true);
    console.log("Duplicate payload rejection: PASS");

    const job = await claimNextDelivery();

    assert.equal(job.status, "PROCESSING");
    assert.equal(job.attempts, 1);
    console.log("Atomic job claiming: PASS");

    const second = await claimNextDelivery();

    assert.equal(second, null);
    console.log("Concurrent claim prevention: PASS");

    assert.equal(await failDelivery(job), true);

    const retry = await WebhookDelivery.findById(job._id);

    assert.equal(retry.status, "PENDING");
    assert.ok(retry.nextAttemptAt > new Date());
    console.log("Retry scheduling: PASS");

    await WebhookDelivery.updateOne(
        { _id: job._id },
        { $set: { nextAttemptAt: new Date(0) } }
    );

    const retried = await claimNextDelivery();

    assert.equal(retried.attempts, 2);
    console.log("Retry execution claim: PASS");

    assert.equal(
        await completeDelivery(job, {}),
        false
    );

    console.log("Stale lock rejection: PASS");

    assert.equal(
        await completeDelivery(retried, {
            status: "PROCESSED"
        }),
        true
    );

    const completed = await WebhookDelivery.findById(job._id);

    assert.equal(completed.status, "COMPLETED");
    console.log("Completion persistence: PASS");

    const recovery = await enqueueDelivery({
        ...data,
        deliveryId: crypto.randomUUID(),
        payloadHash: crypto.randomBytes(32).toString("hex")
    });

    const interrupted = await claimNextDelivery();

    await WebhookDelivery.updateOne(
        { _id: interrupted._id },
        { $set: { lockedUntil: new Date(0) } }
    );

    const recovered = await claimNextDelivery();

    assert.equal(recovered.attempts, 2);
    console.log("Expired lock recovery: PASS");

    await WebhookDelivery.updateOne(
        { _id: recovered._id },
        {
            $set: {
                attempts: 3,
                lockedUntil: new Date(0)
            }
        }
    );

    await recoverExhaustedDeliveries();

    const exhausted = await WebhookDelivery.findById(recovery.id);

    assert.equal(exhausted.status, "FAILED");
    console.log("Maximum retry enforcement: PASS");

    console.log("All 11 persistent queue tests passed.");

} finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
}
