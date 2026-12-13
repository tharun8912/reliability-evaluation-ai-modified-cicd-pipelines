import assert from "node:assert/strict";
import crypto from "node:crypto";
import dotenv from "dotenv";
import mongoose from "mongoose";

import WebhookDelivery from "../src/models/WebhookDelivery.js";

import {
    enqueueDelivery,
    claimNextDelivery,
    renewDeliveryLease
} from "../src/services/queueService.js";

dotenv.config();

await mongoose.connect(process.env.MONGODB_URI, {
    dbName: "pipetrust_lease_test_" +
        crypto.randomUUID().replaceAll("-", "")
});

try {
    await WebhookDelivery.init();

    await enqueueDelivery({
        deliveryId: crypto.randomUUID(),
        payloadHash: crypto.randomBytes(32).toString("hex"),
        event: "push",
        repository: "test/repository",
        commit: "a".repeat(40),
        payload: { test: true }
    });

    const job = await claimNextDelivery();

    await WebhookDelivery.updateOne(
        { _id: job._id },
        {
            $set: {
                lockedUntil: new Date(Date.now() + 60000)
            }
        }
    );

    assert.equal(await renewDeliveryLease(job), true);

    const renewed = await WebhookDelivery.findById(job._id);

    assert.ok(
        renewed.lockedUntil.getTime() >
        Date.now() + 600000
    );

    console.log("Valid lease renewal: PASS");

    assert.equal(
        await renewDeliveryLease({
            ...job.toObject(),
            lockToken: crypto.randomUUID()
        }),
        false
    );

    console.log("Invalid ownership rejection: PASS");

    await WebhookDelivery.updateOne(
        { _id: job._id },
        {
            $set: {
                lockedUntil: new Date(0)
            }
        }
    );

    assert.equal(await renewDeliveryLease(job), false);

    console.log("Expired lease rejection: PASS");

    console.log("All 3 lease renewal tests passed.");

} finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
}
