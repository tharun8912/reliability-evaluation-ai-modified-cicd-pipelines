import { useState } from "react";
import { GitBranch, Activity, Database } from "lucide-react";
import DashboardOverview from "./DashboardOverview";
import RepositoryMonitor from "../components/dashboard/RepositoryMonitor";

const tabs = [
    { id: "repository", label: "Repository overview", icon: GitBranch },
    { id: "manual", label: "Manual evaluations", icon: Activity },
    { id: "monitoring", label: "All repository monitoring", icon: Database }
];

export default function Dashboard({ repositoryPanel }) {
    const [active, setActive] = useState("repository");
    return (
        <div className="mx-auto max-w-[1600px]">
            <nav aria-label="Dashboard views" className="flex flex-wrap items-center gap-1 border-b border-slate-800 px-4 pt-3 sm:px-6">
                {tabs.map(({id, label, icon: Icon}) => (
                    <button key={id} type="button" aria-pressed={active === id}
                        onClick={() => setActive(id)}
                        className={`flex items-center gap-2 border-b-2 px-3 py-3 text-sm font-medium transition ${active === id ? "border-blue-400 text-blue-400" : "border-transparent text-slate-400 hover:text-slate-100"}`}>
                        <Icon size={16}/>{label}
                    </button>
                ))}
            </nav>
            {active === "repository" ? repositoryPanel :
                active === "manual" ? <DashboardOverview /> : <RepositoryMonitor />}
        </div>
    );
}
