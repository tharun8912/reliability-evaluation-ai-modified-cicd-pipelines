import HistoricalScans from "./HistoricalScans.jsx";
import AccountScanPanel from "./AccountScanPanel";
import { useState } from "react";
import { Link } from "react-router-dom";
import {
    Activity, ShieldCheck, GitBranch, Database,
    RefreshCw, Settings, ExternalLink, ChevronDown
} from "lucide-react";
import {
    ResponsiveContainer, BarChart, Bar, LineChart, Line, XAxis, YAxis,
    CartesianGrid, Tooltip, Legend, Cell, PieChart, Pie
} from "recharts";
import { summarizeRepository } from "./repositoryAnalytics.mjs";
import RepositoryCorrection from "./RepositoryCorrection";

const repoKey = r => `${r.installationId}:${r.id}`;
const panel = "min-w-0 rounded-xl border border-slate-800 bg-slate-900 p-5";
const field = "rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm";
const action = "flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium hover:bg-blue-500 disabled:opacity-50";
const tooltip = { backgroundColor: "#0f172a", border: "1px solid #334155", borderRadius: 8 };
const colors = ["#22c55e", "#ef4444", "#f59e0b"];

function Gate({ decision }) {
    return <span className={`font-semibold ${decision === "PASS" ? "text-emerald-400" : decision === "FAIL" ? "text-red-400" : "text-amber-400"}`}>
        {decision || "Not evaluated"}
    </span>;
}

function ChartPanel({ title, subtitle, children, empty }) {
    return (
        <section className={panel}>
            <h3 className="font-semibold text-lg">{title}</h3>
            <p className="mt-1 mb-4 text-xs text-slate-400">{subtitle}</p>
            {empty ? <div className="flex h-52 items-center justify-center text-center text-sm text-slate-400">{empty}</div> :
                <div className="h-52 min-w-0 w-full"><ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer></div>}
        </section>
    );
}
function Metric({ label, value, icon: Icon, color, detail }) {
    return (
        <div className={panel}>
            <Icon size={25} className={color}/>
            <p className="mt-4 text-sm text-slate-400">{label}</p>
            <p className={`mt-2 text-3xl font-bold ${color}`}>{value ?? "—"}</p>
            {detail && <p className="mt-2 text-xs text-slate-500">{detail}</p>}
        </div>
    );
}

function GateDonut({ label, decision, score }) {
    const color =
        decision === "PASS" ? "#22c55e" :
        decision === "FAIL" ? "#ef4444" :
        decision === "INCONCLUSIVE" ? "#f59e0b" :
        "#475569";
    const available = ["PASS", "FAIL", "INCONCLUSIVE"].includes(decision);
    return (
        <div className="min-w-0 text-center">
            <h4 className="text-sm font-semibold text-slate-300">{label}</h4>
            <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                        <Pie
                            data={[{ name: decision || "Not evaluated", value: 1 }]}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={48}
                            outerRadius={72}
                            fill={color}
                            stroke="none"
                            isAnimationActive={false}
                        />
                    </PieChart>
                </ResponsiveContainer>
            </div>
            <p className="text-xl font-bold" style={{ color }}>
                {available ? decision : "Not evaluated"}
            </p>
            <p className="mt-1 text-sm text-slate-400">
                {Number.isFinite(score) ? score + "/100" : "No score"}
            </p>
        </div>
    );
}export default function RepositoryDashboard({
    account, selected, setSelected, chosen, setChosen, reports, loading,
    busy, message, error, loadAccount, connect, refresh
}) {
    const [manage, setManage] = useState(!account.repositories.some(r => r.connected));
    const current = account.repositories.find(r => repoKey(r) === selected);
    const [proposalState, setProposalState] = useState(null);
    const defaultScans = reports.filter(r =>
        ["initial_scan", "push"].includes(r.event) &&
        r.status === "COMPLETED" &&
        Array.isArray(r.result?.results)
    );
    const { latest, workflows, findings, groups, minimum } =
        summarizeRepository(defaultScans);
    const { comparison, pairs, counts, trend } =
        summarizeRepository(reports);
    const proposalMatches =
        proposalState?.identity?.repositoryId === current?.id &&
        proposalState?.identity?.installationId === current?.installationId &&
        proposalState?.identity?.commit === latest?.commit;
    const candidate = proposalMatches ? proposalState : null;
    const proposedReport =
        candidate && !candidate.loading && !candidate.busy && !candidate.error
            ? candidate.report
            : null;
    const proposedGate = proposedReport?.modifiedGate ??
        (candidate?.busy ? "Validating" :
         candidate?.loading ? "Loading" :
         candidate?.error ? "Unavailable" : "Not generated");
    const proposalDetail = candidate?.identity?.path
        ? candidate.identity.path + " — proposal only"
        : "Generate a repository correction first";
    const pending = reports.some(r => ["PENDING", "PROCESSING"].includes(r.status));
    const latestScan = reports.find(r => r.event === "initial_scan");
    const workflowChart = workflows.filter(w => Number.isFinite(w.modifiedScore))
        .map(w => ({ name: w.path?.split("/").pop() || "Workflow", path: w.path, score: w.modifiedScore }));
    const comparisonChart = pairs.map(w => ({ name: w.path?.split("/").pop() || "Workflow", original: w.originalScore, modified: w.modifiedScore }));
    const severityData = Object.entries(groups).map(([name, count]) => ({ name, count }));
    const gateData = counts.filter(r => r.count > 0).map(r => ({ name: r.decision, value: r.count }));
    const gateColor = { PASS: colors[0], FAIL: colors[1], INCONCLUSIVE: colors[2] };

    return (
        <section className="space-y-6 p-4 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 className="text-3xl font-bold">Reliability Overview</h2>
                    <p className="mt-2 text-sm text-slate-400">Monitor policy scores, regressions and security findings for your selected repository.</p>
                </div>
                <button type="button" onClick={refresh} disabled={!current || loading} className={action}>
                    <RefreshCw size={16} className={loading ? "animate-spin" : ""}/> Refresh
                </button>
            </div>
            <AccountScanPanel
    key={account.user.id}
    onSynced={loadAccount}
    onSelect={async key => {
        await loadAccount();
        setSelected(key);
    }}
/>
<div className={panel + " space-y-4"}>
                <div className="flex flex-wrap items-end gap-3">
                    <label className="min-w-[160px] flex-1">
                        <span className="mb-2 block text-xs font-medium text-slate-400">GitHub repository</span>
                        <select className={field + " w-full"} value={selected} onChange={event => setSelected(event.target.value)}>
                            {!current && <option value="">Select an authorized repository</option>}
                            {account.repositories.map(repo => <option key={repoKey(repo)} value={repoKey(repo)}>{repo.name}</option>)}
                        </select>
                    </label>
                    <button className={action} disabled={!current?.canConnect || busy} onClick={() => connect([selected])}>
                        {busy ? "Submitting..." : current?.connected ? "Scan latest commit" : "Connect & scan"}
                    </button>
                    {current && <a className={field + " flex items-center gap-2 text-blue-300"} href={current.url} target="_blank" rel="noreferrer"><ExternalLink size={16}/> GitHub</a>}
                    <button type="button" aria-expanded={manage} className={field + " flex items-center gap-2 text-slate-300"} onClick={() => setManage(v => !v)}>
                        <Settings size={16}/> Manage repositories <ChevronDown size={15} className={manage ? "rotate-180" : ""}/>
                    </button>
                </div>
                {manage && <div className="space-y-3 border-t border-slate-800 pt-4">
                    <div className="flex flex-wrap gap-2 items-center">
                        <a href={account.installUrl} target="_blank" rel="noreferrer" className={field + " text-blue-300"}>Install / manage GitHub App</a>
                        <button className={field} onClick={loadAccount} disabled={busy}>Discover repositories</button>
                        <button className={action} onClick={() => connect(chosen)} disabled={busy || !chosen.length}>Connect & scan selected ({chosen.length})</button>
                    </div>
                    <div className="max-h-56 overflow-auto divide-y divide-slate-800 rounded-lg border border-slate-800">
                        {!account.repositories.length && <p className="p-4 text-sm text-slate-400">Install the app on a repository, then discover repositories again.</p>}
                        {account.repositories.map(repo => <label key={repoKey(repo)} className="flex items-center gap-3 p-3 text-sm">
                            <input type="checkbox" disabled={busy || !repo.canConnect} checked={chosen.includes(repoKey(repo))} onChange={event => setChosen(previous => event.target.checked ? [...previous, repoKey(repo)] : previous.filter(k => k !== repoKey(repo)))}/>
                            <span className="min-w-0 flex-1 break-all">{repo.name}</span>
                            <span className="text-xs text-slate-400">{repo.connected ? "Connected" : repo.canConnect ? "Available" : "Read access only"}</span>
                        </label>)}
                    </div>
                </div>}
                {message && <p role="status" className="text-sm text-blue-300">{message}</p>}
                {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
                {pending && <p role="status" className="text-sm text-blue-300">Scan queued or processing. Results refresh automatically.</p>}
                {latestScan?.status === "FAILED" && <p className="text-sm text-red-400">Latest initial scan failed. Repository administrators can retry.</p>}
            </div>
            {!current ? <p className={panel + " text-slate-400"}>Connect a repository to view its CI/CD reports.</p> : <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <Metric label="Current repository score" value={minimum == null ? null : minimum + "/100"} icon={Activity} color="text-emerald-400"/>
                    <Metric label="Workflows evaluated" value={latest ? workflows.length : null} icon={GitBranch} color="text-amber-400"/>
                    <Metric label="Security findings" value={latest ? findings.length : null} icon={ShieldCheck} color="text-blue-400"/>
                    <Metric label="Current quality gate" value={latest?.result?.decision} icon={Database} color={latest?.result?.decision === "PASS" ? "text-emerald-400" : latest?.result?.decision === "FAIL" ? "text-red-400" : "text-slate-400"}/>
                </div>
                {latest ? <p className="text-xs text-slate-400">
                    Latest completed evaluation: {latest.commit?.slice(0, 7)} · {latest.event?.replaceAll("_", " ")} · {new Date(latest.completedAt || latest.createdAt).toLocaleString()}
                </p> : <p className="text-sm text-slate-400">{loading ? "Loading repository reports..." : "No completed scoped evaluation yet. Scan this repository to generate a report."}</p>}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
    <Metric
        label="Proposed workflow score"
        value={Number.isFinite(proposedReport?.modifiedScore)
            ? proposedReport.modifiedScore + "/100"
            : "—"}
        icon={Activity}
        color="text-amber-400"
        detail={proposalDetail}
    />
    <Metric
        label="Proposed quality gate"
        value={proposedGate}
        icon={ShieldCheck}
        color={proposedGate === "PASS"
            ? "text-emerald-400"
            : proposedGate === "FAIL"
            ? "text-red-400"
            : "text-slate-400"}
        detail={proposedReport
            ? "Validated proposal. Repository remains unchanged until merged."
            : "No validated proposal available."}
    />
</div>
<RepositoryCorrection
    repository={current}
    deliveries={reports}
    onProposalChange={setProposalState}
/>
                <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                    <ChartPanel title="Workflow policy scores" subtitle="Latest completed evaluation · score out of 100" empty={!workflowChart.length && "No scored workflows yet."}>
                        <BarChart data={workflowChart} margin={{top: 5, right: 10, left: -12, bottom: 5}}>
                            <CartesianGrid stroke="#243145" strokeDasharray="3 3" vertical={false}/>
                            <XAxis dataKey="name" tick={{fill:"#94a3b8",fontSize:11}}/>
                            <YAxis domain={[0,100]} tick={{fill:"#94a3b8",fontSize:11}}/>
                            <Tooltip contentStyle={tooltip} labelStyle={{color:"#e2e8f0"}} itemStyle={{color:"#e2e8f0"}} cursor={{fill:"#1e293b"}}/>
                            <Bar dataKey="score" name="Current score" fill="#3b82f6" radius={[5,5,0,0]} maxBarSize={64}/>
                        </BarChart>
                    </ChartPanel>
                    <ChartPanel
    title="Original vs proposed scores"
    subtitle="Independently validated policy scores for the selected workflow"
    empty={!proposedReport && "Generate a correction to view the comparison."}
>
    <BarChart
        data={[
            { name: "Original", score: proposedReport?.originalScore },
            { name: "Modified", score: proposedReport?.modifiedScore }
        ]}
        margin={{top: 10, right: 15, left: -10, bottom: 5}}
    >
        <CartesianGrid stroke="#243145" strokeDasharray="3 3" vertical={false}/>
        <XAxis dataKey="name" tick={{fill: "#94a3b8"}}/>
        <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]}
            tick={{fill: "#94a3b8"}}/>
        <Tooltip contentStyle={tooltip} cursor={{fill: "#1e293b"}}/>
        <Bar dataKey="score" name="Policy score" maxBarSize={85} radius={[6, 6, 0, 0]}>
            <Cell fill="#3b82f6"/>
            <Cell fill="#22c55e"/>
        </Bar>
    </BarChart>
</ChartPanel><ChartPanel title="Pull request comparison" subtitle={comparison ? "Latest paired evaluation · " + comparison.commit?.slice(0,7) : "Base commit vs proposed workflow changes"} empty={!comparisonChart.length && "No paired pull request comparison yet. The AI correction comparison appears above."}>
                        <BarChart data={comparisonChart} margin={{top: 5, right: 10, left: -12, bottom: 5}}>
                            <CartesianGrid stroke="#243145" strokeDasharray="3 3" vertical={false}/>
                            <XAxis dataKey="name" tick={{fill:"#94a3b8",fontSize:11}}/>
                            <YAxis domain={[0,100]} tick={{fill:"#94a3b8",fontSize:11}}/>
                            <Tooltip contentStyle={tooltip} labelStyle={{color:"#e2e8f0"}} itemStyle={{color:"#e2e8f0"}} cursor={{fill:"#1e293b"}}/>
                            <Legend/>
                            <Bar dataKey="original" name="Original" fill="#10b981" maxBarSize={48} radius={[4,4,0,0]}/>
                            <Bar dataKey="modified" name="Modified" fill="#f59e0b" maxBarSize={48} radius={[4,4,0,0]}/>
                        </BarChart>
                    </ChartPanel>
                    <ChartPanel title="Evaluation score trend" subtitle="Minimum score per completed scan or PR, oldest to newest" empty={!trend.length && "No score history yet."}>
                        <LineChart data={trend} margin={{top: 8,right: 12,left: -12,bottom: 5}}>
                            <CartesianGrid stroke="#243145" strokeDasharray="3 3"/>
                            <XAxis dataKey="commit" tick={{fill:"#94a3b8",fontSize:11}}/>
                            <YAxis domain={[0,100]} tick={{fill:"#94a3b8",fontSize:11}}/>
                            <Tooltip contentStyle={tooltip} labelStyle={{color:"#e2e8f0"}} itemStyle={{color:"#e2e8f0"}}/>
                            <Line type="monotone" dataKey="score" name="Minimum score" stroke="#60a5fa" strokeWidth={2} dot={{r:4}}/>
                        </LineChart>
                    </ChartPanel>
                    <section className={panel}>
    <h3 className="text-lg font-semibold">
        Current vs proposed quality gate
    </h3>
    <p className="mt-1 text-xs text-slate-400">
        Selected workflow comparison. Proposed changes are not yet applied.
    </p>
    <div className="mt-5 grid grid-cols-2 gap-4">
        <GateDonut
            label="Current workflow"
            decision={workflows.find(w => w.path === candidate?.identity?.path)?.decision}
            score={workflows.find(w => w.path === candidate?.identity?.path)?.modifiedScore}
        />
        <GateDonut
            label="Proposed workflow"
            decision={proposedReport?.modifiedGate}
            score={proposedReport?.modifiedScore}
        />
    </div>
</section><ChartPanel title="Recorded quality gate outcomes" subtitle="Completed evaluations among the latest 30 deliveries" empty={!gateData.length && "No completed quality gates yet."}>
                        <PieChart>
                            <Pie data={gateData} nameKey="name" dataKey="value" innerRadius={48} outerRadius={77} paddingAngle={3}>
                                {gateData.map(row => <Cell key={row.name} fill={gateColor[row.name]}/>)}
                            </Pie>
                            <Legend/><Tooltip contentStyle={tooltip} itemStyle={{color:"#e2e8f0"}}/>
                        </PieChart>
                    </ChartPanel>
                </div>
                <AccountScanPanel
    key={account.user.id}
    onSynced={loadAccount}
    onSelect={async key => {
        await loadAccount();
        setSelected(key);
    }}
/>
<div className={panel + " space-y-4"}>
                    <div className="flex flex-wrap justify-between gap-2">
                        <h3 className="text-lg font-semibold">Workflow findings</h3>
                        <div className="flex gap-2 flex-wrap">{severityData.map(r => <span className="rounded-md bg-slate-800 px-2 py-1 text-xs text-slate-300" key={r.name}>{r.name}: {r.count}</span>)}</div>
                    </div>
                    {workflows.map((workflow, index) => {
                        const issues = [...(workflow.failures || []), ...(workflow.securityFindings || []).map(issue => issue.message), ...(workflow.reason ? [workflow.reason] : [])].filter(Boolean);
                        return <article key={workflow.path + index} className="rounded-lg border border-slate-800 p-4">
                            <div className="flex flex-wrap justify-between gap-2">
                                <span className="break-all text-sm font-medium">{workflow.path}</span>
                                <span className="flex items-center gap-3 text-sm">{Number.isFinite(workflow.modifiedScore) && <span className="text-slate-300">{workflow.modifiedScore}/100</span>}<Gate decision={workflow.decision}/></span>
                            </div>
                            {issues.length ? <ul className="mt-3 space-y-1 text-sm text-amber-300">{issues.map((issue,i) => <li key={i}>{issue}</li>)}</ul> :
                                <p className="mt-2 text-xs text-slate-400">No reported policy findings.</p>}
                        </article>;
                    })}
                    {!workflows.length && <p className="text-sm text-slate-400">No workflow findings available.</p>}
                    {findings.length > 0 && <Link className="inline-flex items-center gap-2 text-sm text-blue-400 hover:underline" to="/correct">Open AI Correction <ExternalLink size={13}/></Link>}
                </div>
                <HistoricalScans key={`${current.installationId}:${current.id}`} repository={current} />
<div className={panel}>
                    <h3 className="text-lg font-semibold mb-4">Scan and webhook history</h3>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="text-slate-400"><tr>{["Commit","Event","Queue","Gate","Date"].map(label => <th className="px-3 py-2" key={label}>{label}</th>)}</tr></thead>
                            <tbody>{reports.map(report => <tr key={report._id} className="border-t border-slate-800">
                                <td className="px-3 py-3 font-mono">{report.commit?.slice(0,7) || "—"}</td>
                                <td className="px-3 py-3">{report.event?.replaceAll("_", " ")}</td>
                                <td className="px-3 py-3">{report.status}</td>
                                <td className="px-3 py-3"><Gate decision={report.result?.decision}/></td>
                                <td className="px-3 py-3 whitespace-nowrap">{new Date(report.createdAt).toLocaleString()}</td>
                            </tr>)}</tbody>
                        </table>
                    </div>
                    {!reports.length && <p className="mt-3 text-sm text-slate-400">No deliveries for this repository.</p>}
                    <p className="mt-4 text-xs text-slate-500">Latest 30 deliveries. Policy scores do not verify runtime reliability.</p>
                </div>
            </>}
        </section>
    );
}
