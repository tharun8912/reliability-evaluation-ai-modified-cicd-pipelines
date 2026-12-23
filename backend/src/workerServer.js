import dotenv from "dotenv";
import mongoose from "mongoose";

import ConnectedRepository from "./models/ConnectedRepository.js";
import WebhookDelivery from "./models/WebhookDelivery.js";

import {
    startWorker,
    stopWorker
} from "./workers/webhookWorker.js";

dotenv.config();

await mongoose.connect(
    process.env.MONGODB_URI,
    {
        serverSelectionTimeoutMS: 5000
    }
);

await WebhookDelivery.init();
await ConnectedRepository.init();

console.log("Worker connected to MongoDB");

startWorker();

let shuttingDown = false;

async function shutdown() {
    if (shuttingDown) {
        return;
    }

    shuttingDown = true;

    console.log("Stopping worker safely");

    await stopWorker();
    await mongoose.disconnect();

    process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
