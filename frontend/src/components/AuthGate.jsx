import { useCallback, useEffect, useState } from "react";
import { ShieldCheck, LogOut, GitBranch, Users } from "lucide-react";

import RepositoryDashboard from "./dashboard/RepositoryDashboard";

const repoKey = r => `${r.installationId}:${r.id}`;

async function request(path, options = {}) {
    const response = await fetch("/api/auth" + path, options);
    const data = await response.json();
    if (!response.ok) {
        const error = new Error(data.error || "Request failed");
        error.status = response.status;
        throw error;
    }
    return data;
}

export default function AuthGate({ children }) {
    const [account, setAccount] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [selected, setSelected] = useState("");
    const [chosen, setChosen] = useState([]);
    const [reportState, setReportState] = useState({ key: "", deliveries: [] });
    const reports = reportState.key === selected ? reportState.deliveries : [];
    const [reportLoading, setReportLoading] = useState(false);
    const [refresh, setRefresh] = useState(0);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState("");

    const handleError = useCallback(err => {
        if (err.status === 401) {
            setAccount(null);
            setReportState({ key: "", deliveries: [] });
            setError("Sign in again to refresh GitHub access.");
        } else setError(err.message);
    }, []);

    const loadAccount = useCallback(async () => {
        try {
            const data = await request("/me");
            setAccount(data);
            const firstRepository = data.repositories.find(r => r.connected) || data.repositories[0];
            setSelected(previous => data.repositories.some(r => repoKey(r) === previous)
                ? previous : (firstRepository ? repoKey(firstRepository) : ""));
            setChosen(previous => previous.filter(key =>
                data.repositories.some(r => repoKey(r) === key && r.canConnect)));
            setError("");
        } catch (err) {
            if (err.status === 401) setAccount(null);
            else handleError(err);
        } finally {
            setLoading(false);
        }
    }, [handleError]);

    useEffect(() => { loadAccount(); }, [loadAccount]);

    useEffect(() => {
        setReportState({ key: "", deliveries: [] });
        if (!selected || !account) { setReportLoading(false); return; }
        setReportLoading(true);
        const controller = new AbortController();
        let running = false;
        const [installationId, repositoryId] = selected.split(":");
        async function load() {
            if (running) return;
            running = true;
            try {
                const data = await request(`/repository?installationId=${installationId}&repositoryId=${repositoryId}`,
                    { signal: controller.signal });
                if (!controller.signal.aborted) {
                    setReportState({ key: selected, deliveries: data.deliveries || [] });
                    setError("");
                }
            } catch (err) {
                if (err.name !== "AbortError" && !controller.signal.aborted) {
                    // Never show stale repository reports after access changes.
                    setReportState({ key: "", deliveries: [] });
                    handleError(err);
                }
            } finally {
                running = false;
                if (!controller.signal.aborted) setReportLoading(false);
            }
        }
        load();
        const timer = setInterval(load, 15000);
        return () => { clearInterval(timer); controller.abort(); };
    }, [selected, account, refresh, handleError]);

    async function connect(keys) {
        const targets = account.repositories.filter(r =>
            keys.includes(repoKey(r)) && r.canConnect);
        if (!targets.length) return;
        setBusy(true);
        setMessage("");
        setError("");
        const failed = [];
        let queued = 0;
        for (const repo of targets) {
            try {
                await request("/connect", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ installationId: repo.installationId, repositoryId: repo.id })
                });
                queued++;
            } catch (err) {
                failed.push(repo.name + ": " + err.message);
                if (err.status === 401) { handleError(err); break; }
            }
        }
        await loadAccount();
        setRefresh(value => value + 1);
        setMessage(`${queued} repository connection/scan request(s) accepted. Results update automatically.`);
        if (failed.length) setError(failed.join("; "));
        setBusy(false);
    }

    async function logout(switchAccount = false) {
        const destination = switchAccount ? "/api/auth/github/start" : "/";
        try {
            await request("/logout", { method: "POST" });
            window.location.href = destination;
        } catch (err) {
            if (err.status === 401) window.location.href = destination;
            else handleError(err);
        }
    }

    if (loading) return <div className="min-h-screen bg-slate-950 p-10 text-slate-300">Checking authentication...</div>;

    if (!account) {
        const auth = new URLSearchParams(window.location.search).get("auth");
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-950 text-white p-6">
                <div className="max-w-md w-full rounded-2xl border border-slate-800 bg-slate-900 p-10 text-center">
                    <ShieldCheck className="mx-auto text-blue-400 mb-6" size={56}/>
                    <h1 className="text-3xl font-bold">PipeTrust AI</h1>
                    <p className="text-slate-400 my-5">CI/CD security and reliability monitoring</p>
                    <p className="mb-5 text-sm text-slate-400">Choose your GitHub account to access your authorized repositories.</p>
                    {(error || auth) && <p className="text-red-400 mb-4">
                        {error || (auth === "denied" ? "This account is not enabled for this deployment." : "Authentication unsuccessful. Check GitHub App access.")}
                    </p>}
                    <a href="/api/auth/github/start" className="flex justify-center items-center gap-3 rounded-lg bg-blue-600 hover:bg-blue-500 p-4">
                        <GitBranch size={22}/> Sign in with GitHub
                    </a>
                </div>
            </div>
        );
    }

    const repositoryPanel = (
        <RepositoryDashboard account={account} selected={selected}
            setSelected={setSelected} chosen={chosen} setChosen={setChosen}
            reports={reports} loading={reportLoading || (!!selected && reportState.key !== selected && !error)}
            busy={busy} message={message} error={error}
            loadAccount={loadAccount} connect={connect}
            refresh={() => setRefresh(value => value + 1)} />
    );

    return (
        <div className="flex h-dvh flex-col overflow-hidden bg-slate-950 text-slate-100">
            <header className="z-50 flex shrink-0 flex-wrap items-center justify-between gap-3
                               border-b border-slate-800 bg-slate-900 px-4 py-3 sm:px-6">
                <div className="flex items-center gap-3">
                    <ShieldCheck className="text-blue-400" size={24}/>
                    <span className="text-sm text-slate-300">Signed in as <strong className="text-white">@{account.user.login}</strong></span>
                </div>
                <div className="flex flex-wrap gap-2">
                    <button onClick={() => logout(true)} className="flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:text-white">
                        <Users size={17}/> Switch account
                    </button>
                    <button onClick={() => logout(false)} className="flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:border-red-500 hover:text-red-300">
                        <LogOut size={18}/> GitHub Logout
                    </button>
                </div>
                {error && <p role="alert" className="w-full text-sm text-red-400">{error}</p>}
            </header>
            {children(repositoryPanel)}
        </div>
    );
}
