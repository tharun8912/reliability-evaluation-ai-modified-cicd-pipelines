const deliveries = new Map();

const TTL = 24 * 60 * 60 * 1000;
const MAX_DELIVERIES = 10000;

export function claimDelivery(id) {
    if (
        typeof id !== "string" ||
        !/^[a-f0-9-]{36}$/i.test(id)
    ) {
        return "INVALID";
    }

    const now = Date.now();

    for (const [key, record] of deliveries) {
        if (
            record.status === "COMPLETED" &&
            now - record.timestamp > TTL
        ) {
            deliveries.delete(key);
        }
    }

    if (deliveries.has(id)) {
        return "DUPLICATE";
    }

    if (deliveries.size >= MAX_DELIVERIES) {
        return "CAPACITY_REACHED";
    }

    deliveries.set(id, {
        status: "PROCESSING",
        timestamp: now
    });

    return "ACCEPTED";
}

export function completeDelivery(id) {
    deliveries.set(id, {
        status: "COMPLETED",
        timestamp: Date.now()
    });
}

export function releaseDelivery(id) {
    deliveries.delete(id);
}
