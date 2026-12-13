import {
    claimNextDelivery,
    completeDelivery,
    failDelivery,
    recoverExhaustedDeliveries,
    renewDeliveryLease
} from "../services/queueService.js";

import {
    processGithubEvent
} from "../services/githubEventService.js";

import {
    startLeaseHeartbeat
} from "../services/leaseHeartbeatService.js";

const POLL_INTERVAL = 2000;
const JOB_TIMEOUT = 600000;

let running = false;
let workerPromise = null;

const sleep = (ms) =>
    new Promise(resolve => setTimeout(resolve, ms));

async function processNextJob() {
    await recoverExhaustedDeliveries();

    const job = await claimNextDelivery();

    if (!job) return false;

    const controller = new AbortController();

    const timeout = setTimeout(() => {
        controller.abort(
            new Error("Job processing timeout")
        );
    }, JOB_TIMEOUT);

    const stopHeartbeat = startLeaseHeartbeat(
        job,
        controller
    );

    console.log("Processing delivery:", job.deliveryId);
    console.log("Repository:", job.repository);
    console.log("Attempt:", job.attempts);

    try {
        const result = await processGithubEvent(
            job.event,
            job.payload,
            {
                signal: controller.signal,

                beforePublish: async () => {
                    controller.signal.throwIfAborted();

                    const owned =
                        await renewDeliveryLease(job);

                    if (!owned) {
                        controller.abort(
                            new Error("Worker lease lost")
                        );
                    }

                    controller.signal.throwIfAborted();
                }
            }
        );

        controller.signal.throwIfAborted();

        if (
            !["PROCESSED", "NO_WORKFLOWS"]
                .includes(result.status)
        ) {
            throw new Error("Unexpected processing result");
        }

        await stopHeartbeat();

        controller.signal.throwIfAborted();

        const completed = await completeDelivery(
            job,
            result
        );

        if (!completed) {
            console.error("Processing lock lost");
            return true;
        }

        console.log("Delivery completed:", job.deliveryId);
        console.log("Result:", result.status);

    } catch {
        await stopHeartbeat();

        const updated = await failDelivery(job);

        console.error(
            updated
                ? "Delivery failed; retry policy applied"
                : "Delivery lock lost"
        );

    } finally {
        clearTimeout(timeout);
        await stopHeartbeat();
    }

    return true;
}

async function workerLoop() {
    while (running) {
        try {
            const processed = await processNextJob();

            if (!processed) {
                await sleep(POLL_INTERVAL);
            }

        } catch {
            console.error("Queue worker error");
            await sleep(POLL_INTERVAL);
        }
    }
}

export function startWorker() {
    if (running || workerPromise) return;

    running = true;

    console.log("PipeTrust AI queue worker started");
    console.log("Job timeout target: 10 minutes");
    console.log("Lease heartbeat: 60 seconds");

    workerPromise = workerLoop().finally(() => {
        workerPromise = null;
    });
}

export async function stopWorker() {
    running = false;

    if (workerPromise) {
        await workerPromise;
    }

    console.log("PipeTrust AI queue worker stopped");
}
