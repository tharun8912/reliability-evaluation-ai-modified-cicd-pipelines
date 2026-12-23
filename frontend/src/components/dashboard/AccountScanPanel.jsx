import { useCallback, useEffect, useRef, useState } from "react";
const key = r => `${r.installationId}:${r.id}`;
async function request(options = {}) {
    const response = await fetch(
        "/api/auth/auto-scan",
        options
    );
    const data = await response.json();
    if (!response.ok) {
        throw new Error(data.error || "Request failed");
    }
    return data;
}
export default function AccountScanPanel({
    onSelect,
    onSynced
}) {
    const [data, setData] = useState(null);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const lock = useRef(false);
    const attempted = useRef(new Set());
    const load = useCallback(async signal => {
        const result = await request({ signal });
        if (!signal?.aborted) setData(result);
        return result;
    }, []);
    const sync = useCallback(async (
        mode,
        signal
    ) => {
        if (lock.current) return;
        lock.current = true;
        setBusy(true);
        setError("");
        let queued = 0;
        let failed = [];
        let cursor = "";
        let remaining = false;
        try {
            for (let page = 0; page < 8; page++) {
                const result = await request({
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    signal,
                    body: JSON.stringify({
                        ...(page === 0 ? mode : {}),
                        cursor
                    })
                });
                queued += result.queued || 0;
                failed.push(...(result.failed || []));
                for (const id of result.processed || []) {
                    attempted.current.add(id);
                }
                cursor = result.nextCursor || "";
                remaining = Boolean(cursor);
                if (!result.enabled || !cursor) break;
            }
            if (!signal?.aborted) {
                setMessage(
                    `${queued} new scans queued. ` +
                    `${failed.length} could not be queued.` +
                    (remaining ? " More repositories remain." : "")
                );
                if (failed.length) {
                    setError(
                        failed.map(f =>
                            `${f.name}: ${f.reason}`
                        ).join("; ")
                    );
                }
                await load(signal);
                await onSynced();
            }
        } catch (err) {
            if (!signal?.aborted) {
                setError(err.message);
            }
        } finally {
            lock.current = false;
            if (!signal?.aborted) {
                setBusy(false);
            }
        }
    }, [load, onSynced]);
    useEffect(() => {
        const controller = new AbortController();
        async function tick() {
            if (lock.current || controller.signal.aborted) {
                return;
            }
            try {
                const result = await load(
                    controller.signal
                );
                const missing = result.repositories.some(r =>
                    r.needsScan &&
                    !attempted.current.has(key(r))
                );
                if (result.enabled && missing) {
                    await sync(
                        {},
                        controller.signal
                    );
                }
            } catch (err) {
                if (!controller.signal.aborted) {
                    setError(err.message);
                }
            }
        }
        tick();
        const timer = setInterval(tick, 45000);
        return () => {
            controller.abort();
            clearInterval(timer);
        };
    }, [load, sync]);
    const repositories = data?.repositories || [];
    function status(repo) {
        if (repo.resultStatus === "NO_WORKFLOWS") {
            return "No CI/CD workflow";
        }
        if (repo.scanStatus === "FAILED") {
            return "Scan failed";
        }
        if (repo.scanStatus === "PENDING" ||
            repo.scanStatus === "PROCESSING") {
            return repo.scanStatus;
        }
        if (repo.scanStatus === "COMPLETED") {
            return repo.gate || "Completed";
        }
        return repo.canConnect
            ? "Awaiting scan"
            : "Read access only";
    }
    return (
        <section className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap justify-between gap-3">
                <div>
                    <h2 className="text-xl font-bold">
                        All Authorized Repositories
                    </h2>
                    <p className="text-sm text-slate-400 mt-1">
                        {repositories.length} repositories discovered
                    </p>
                </div>
                <button
                    disabled={busy || !data}
                    onClick={() => sync({
                        enabled: !data.enabled
                    })}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm disabled:opacity-50"
                >
                    {busy
                        ? "Synchronizing..."
                        : data?.enabled
                            ? "Disable automatic onboarding"
                            : "Enable automatic scanning"}
                </button>
            </div>
            <p className="text-sm text-slate-400">
                Automatically scan newly authorized repositories.
                Disabling onboarding does not disconnect existing monitored repositories.
            </p>
            <div className="flex flex-wrap gap-3 items-center">
                <a
                    href="https://github.com/settings/installations"
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm text-blue-400 underline"
                >
                    Manage GitHub repository permissions
                </a>
                <button
                    disabled={busy || !data?.enabled}
                    onClick={() => sync({})}
                    className="rounded-lg border border-slate-700 px-3 py-2 text-sm"
                >
                    Sync authorized repositories
                </button>
            </div>
            {message && (
                <p className="text-sm text-blue-300">
                    {message}
                </p>
            )}
            {error && (
                <p className="text-sm text-red-400">
                    {error}
                </p>
            )}
            <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                    <thead className="text-slate-400">
                        <tr>
                            <th className="p-3">Repository</th>
                            <th className="p-3">Policy score</th>
                            <th className="p-3">Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        {repositories.map(repo => (
                            <tr
                                key={key(repo)}
                                className="border-t border-slate-800"
                            >
                                <td className="p-3">
                                    <button
                                        onClick={() => onSelect(key(repo))}
                                        className="text-left text-blue-400 hover:underline"
                                    >
                                        {repo.name}
                                    </button>
                                </td>
                                <td className="p-3">
                                    {repo.score == null
                                        ? "—"
                                        : `${repo.score}/100`}
                                </td>
                                <td className="p-3 text-slate-300">
                                    {status(repo)}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </section>
    );
}
