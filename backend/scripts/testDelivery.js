import assert from "node:assert/strict";
import crypto from "node:crypto";

import {
    claimDelivery,
    completeDelivery,
    releaseDelivery
} from "../src/services/deliveryService.js";

const id = crypto.randomUUID();

assert.equal(claimDelivery(id), "ACCEPTED");
console.log("New delivery: PASS");

assert.equal(claimDelivery(id), "DUPLICATE");
console.log("Concurrent duplicate rejection: PASS");

completeDelivery(id);

assert.equal(claimDelivery(id), "DUPLICATE");
console.log("Completed duplicate rejection: PASS");

const retry = crypto.randomUUID();

assert.equal(claimDelivery(retry), "ACCEPTED");
releaseDelivery(retry);
assert.equal(claimDelivery(retry), "ACCEPTED");

console.log("Failed delivery retry: PASS");

assert.equal(claimDelivery(""), "INVALID");
console.log("Invalid delivery ID rejection: PASS");

console.log("All 5 delivery protection tests passed.");
