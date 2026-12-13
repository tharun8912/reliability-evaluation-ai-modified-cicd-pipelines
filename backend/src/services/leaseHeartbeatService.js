import { renewDeliveryLease } from "./queueService.js";

export function startLeaseHeartbeat(job, controller) {
    let stopped = false;
    let timer;
    let pending = Promise.resolve();

    async function heartbeat() {
        if (stopped || controller.signal.aborted) return;

        try {
            const renewed = await renewDeliveryLease(job);

            if (!renewed) {
                controller.abort(new Error("Worker lease lost"));
                return;
            }

            console.log("Lease renewed:", job.deliveryId);

        } catch {
            controller.abort(new Error("Lease renewal failed"));
            return;
        }

        if (!stopped && !controller.signal.aborted) {
            schedule();
        }
    }

    function schedule() {
        timer = setTimeout(() => {
            pending = heartbeat();
        }, 60000);
    }

    schedule();

    return async function stopHeartbeat() {
        stopped = true;
        clearTimeout(timer);
        await pending;
    };
}
