import {
    BarChart,
    Bar,
    LineChart,
    Line,
    PieChart,
    Pie,
    Cell,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
    ResponsiveContainer,
    ReferenceLine
} from "recharts";

const COLORS = [
    "#3b82f6",
    "#22c55e",
    "#f59e0b",
    "#a855f7",
    "#ef4444"
];

const tooltipStyle = {
    backgroundColor: "#0f172a",
    border: "1px solid #334155",
    borderRadius: "8px",
    color: "#f1f5f9"
};

function ChartPanel({ title, subtitle, children }) {
    return (
        <section className="min-w-0 rounded-xl border
                            border-slate-800 bg-slate-900 p-5">
            <h3 className="text-lg font-semibold text-slate-100">
                {title}
            </h3>

            <p className="mb-5 mt-1 text-xs text-slate-400">
                {subtitle}
            </p>

            <div className="h-[280px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                    {children}
                </ResponsiveContainer>
            </div>
        </section>
    );
}

export default function DashboardCharts({ reports = [] }) {

    const chronological = [...reports].reverse();

    const pairedReports = reports.filter(
        r => Number.isFinite(r.originalScore) &&
             Number.isFinite(r.modifiedScore)
    );

    const comparison = pairedReports.find(
        r => r.type === "comparison"
    );

    const correction = pairedReports.find(
        r => r.type === "correction"
    );

    const scoreData = [];

    if (comparison) {
        scoreData.push(
            {
                name: "Original",
                score: comparison.originalScore,
                color: "#3b82f6"
            },
            {
                name: "Modified",
                score: comparison.modifiedScore,
                color: "#ef4444"
            }
        );
    }

    if (correction) {
        scoreData.push({
            name: "Correction output",
            score: correction.modifiedScore,
            color: "#22c55e"
        });
    }

    const distribution = [
        "evaluation",
        "comparison",
        "generation",
        "correction"
    ].map(type => ({
        name: type.charAt(0).toUpperCase() + type.slice(1),
        value: reports.filter(r => r.type === type).length
    })).filter(item => item.value > 0);

    const trendData = chronological.map((r, index) => ({
        name: `R${index + 1}`,
        original: r.originalScore,
        modified: r.modifiedScore,
        findings: r.securityIssueCount,
        type: r.type
    }));

    const outcomeData = [
        {
            name: "Improved",
            count: reports.filter(
                r => r.status === "IMPROVED"
            ).length,
            color: "#22c55e"
        },
        {
            name: "Regression",
            count: reports.filter(
                r => r.status === "REGRESSION"
            ).length,
            color: "#ef4444"
        },
        {
            name: "Unchanged",
            count: reports.filter(
                r => r.status === "UNCHANGED"
            ).length,
            color: "#94a3b8"
        }
    ];

    const deltaData = chronological
        .filter(r => Number.isFinite(r.scoreDifference))
        .map((r, index) => ({
            name: `P${index + 1}`,
            difference: r.scoreDifference,
            type: r.type
        }));

    if (!reports.length) {
        return (
            <section className="mt-8 rounded-xl border
                                border-slate-800 bg-slate-900 p-8
                                text-center text-slate-400">
                No analytics available. Evaluate a pipeline first.
            </section>
        );
    }

    return (
        <div className="mt-8">

            <div className="mb-5">
                <h2 className="text-2xl font-bold">
                    Research Analytics
                </h2>

                <p className="mt-1 text-sm text-slate-400">
                    Analytics from the latest {reports.length} stored reports.
                    Includes development and invalid-input evaluations.
                </p>
            </div>

            <div className="grid gap-5 xl:grid-cols-2">

                <ChartPanel
                    title="Pipeline Score Comparison"
                    subtitle="Latest comparison and correction reports; not necessarily one experiment"
                >
                    <BarChart data={scoreData}>
                        <CartesianGrid
                            stroke="#1e293b"
                            strokeDasharray="3 3"
                        />
                        <XAxis
                            dataKey="name"
                            stroke="#94a3b8"
                            tick={{ fontSize: 11 }}
                        />
                        <YAxis
                            domain={[0, 100]}
                            stroke="#94a3b8"
                        />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Bar
                            dataKey="score"
                            name="Policy Score"
                            radius={[6, 6, 0, 0]}
                            maxBarSize={65}
                        >
                            {scoreData.map((entry, index) => (
                                <Cell
                                    key={index}
                                    fill={entry.color}
                                />
                            ))}
                        </Bar>
                    </BarChart>
                </ChartPanel>

                <ChartPanel
                    title="Evaluation Distribution"
                    subtitle="Report types in the loaded history"
                >
                    <PieChart>
                        <Pie
                            data={distribution}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={60}
                            outerRadius={95}
                            paddingAngle={3}
                            label
                        >
                            {distribution.map((entry, index) => (
                                <Cell
                                    key={index}
                                    fill={COLORS[index % COLORS.length]}
                                />
                            ))}
                        </Pie>
                        <Tooltip contentStyle={tooltipStyle} />
                        <Legend />
                    </PieChart>
                </ChartPanel>

                <ChartPanel
                    title="Pipeline Score Trends"
                    subtitle="Stored scores in chronological order"
                >
                    <LineChart data={trendData}>
                        <CartesianGrid
                            stroke="#1e293b"
                            strokeDasharray="3 3"
                        />
                        <XAxis
                            dataKey="name"
                            stroke="#94a3b8"
                        />
                        <YAxis
                            domain={[0, 100]}
                            stroke="#94a3b8"
                        />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Legend />
                        <Line
                            type="linear"
                            dataKey="original"
                            name="Original Score"
                            stroke="#3b82f6"
                            strokeWidth={2}
                            connectNulls={false}
                        />
                        <Line
                            type="linear"
                            dataKey="modified"
                            name="Modified Score"
                            stroke="#22c55e"
                            strokeWidth={2}
                            connectNulls={false}
                        />
                    </LineChart>
                </ChartPanel>

                <ChartPanel
                    title="Security Findings"
                    subtitle="Detected security policy issues per report"
                >
                    <BarChart data={trendData}>
                        <CartesianGrid
                            stroke="#1e293b"
                            strokeDasharray="3 3"
                        />
                        <XAxis
                            dataKey="name"
                            stroke="#94a3b8"
                        />
                        <YAxis
                            allowDecimals={false}
                            stroke="#94a3b8"
                        />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Bar
                            dataKey="findings"
                            name="Security Findings"
                            fill="#f59e0b"
                            radius={[5, 5, 0, 0]}
                        />
                    </BarChart>
                </ChartPanel>

                <ChartPanel
                    title="Evaluation Outcomes"
                    subtitle="Improvement, regression and unchanged counts"
                >
                    <BarChart data={outcomeData}>
                        <CartesianGrid
                            stroke="#1e293b"
                            strokeDasharray="3 3"
                        />
                        <XAxis
                            dataKey="name"
                            stroke="#94a3b8"
                            tick={{ fontSize: 11 }}
                        />
                        <YAxis
                            allowDecimals={false}
                            stroke="#94a3b8"
                        />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Bar
                            dataKey="count"
                            name="Reports"
                            maxBarSize={65}
                            radius={[5, 5, 0, 0]}
                        >
                            {outcomeData.map((entry, index) => (
                                <Cell
                                    key={index}
                                    fill={entry.color}
                                />
                            ))}
                        </Bar>
                    </BarChart>
                </ChartPanel>

                <ChartPanel
                    title="Score Difference"
                    subtitle="Positive and negative changes across paired evaluations"
                >
                    <BarChart data={deltaData}>
                        <CartesianGrid
                            stroke="#1e293b"
                            strokeDasharray="3 3"
                        />
                        <XAxis
                            dataKey="name"
                            stroke="#94a3b8"
                        />
                        <YAxis
                            domain={[-100, 100]}
                            stroke="#94a3b8"
                        />
                        <ReferenceLine y={0} stroke="#64748b" />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Bar
                            dataKey="difference"
                            name="Score Change"
                        >
                            {deltaData.map((entry, index) => (
                                <Cell
                                    key={index}
                                    fill={
                                        entry.difference > 0
                                            ? "#22c55e"
                                            : entry.difference < 0
                                                ? "#ef4444"
                                                : "#94a3b8"
                                    }
                                />
                            ))}
                        </Bar>
                    </BarChart>
                </ChartPanel>

            </div>

            <p className="mt-4 text-xs text-slate-500">
                These charts visualize policy-based scores.
                They do not establish actual workflow execution reliability.
            </p>

        </div>
    );
}
