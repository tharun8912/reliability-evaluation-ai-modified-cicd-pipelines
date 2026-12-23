import { NavLink } from "react-router-dom";
import {
    ShieldCheck,
    LayoutDashboard,
    FileCode,
    GitCompare,
    Sparkles,
    WandSparkles,
    Shield,
    Terminal,
    History,
    Settings
} from "lucide-react";

const navigation = [
    { name: "Dashboard", path: "/", icon: LayoutDashboard },
    { name: "Evaluate Pipeline", path: "/evaluate", icon: FileCode },
    { name: "Compare Pipelines", path: "/compare", icon: GitCompare },
    { name: "AI Generation", path: "/generate", icon: Sparkles },
    { name: "AI Correction", path: "/correct", icon: WandSparkles },
    { name: "Security Analysis", path: "/security", icon: Shield },
    { name: "Execution Tests", path: "/execution", icon: Terminal },
    { name: "Report History", path: "/history", icon: History },
    { name: "Settings", path: "/settings", icon: Settings }
];

export default function Sidebar() {
    return (
        <aside className="flex h-full w-16 shrink-0 flex-col overflow-y-auto border-r border-slate-800 bg-slate-900 p-2 md:w-64 md:p-4">
            <div className="flex items-center gap-3 px-2 py-4">
                <ShieldCheck size={32} className="text-blue-400" />
                <div className="hidden md:block">
                    <h1 className="text-xl font-bold">PipeTrust AI</h1>
                    <p className="text-xs text-slate-400">
                        CI/CD Reliability
                    </p>
                </div>
            </div>

            <p className="hidden md:block mb-3 mt-6 px-3 text-xs font-semibold tracking-widest text-slate-500">
                WORKSPACE
            </p>

            <nav className="space-y-1 py-3">
                {navigation.map(({ name, path, icon: Icon }) => (
                    <NavLink
                        key={path}
                        to={path}
                        end={path === "/"}
                        title={name}
                        aria-label={name}
                        className={({ isActive }) =>
                            `flex items-center justify-center gap-3 rounded-lg py-3 text-sm transition md:justify-start md:px-3 ${
                                isActive
                                    ? "bg-blue-600/20 text-blue-400"
                                    : "text-slate-400 hover:bg-slate-800 hover:text-white"
                            }`
                        }
                    >
                        <Icon size={18} />
                        <span className="hidden md:inline">{name}</span>
                    </NavLink>
                ))}
            </nav>

            <div className="mt-auto hidden md:block border-t border-slate-800 pt-4">
                <p className="text-xs text-slate-500">
                    PipeTrust AI v1.0.0
                </p>
                <p className="mt-1 text-xs text-slate-500">
                    Research Edition
                </p>
            </div>
        </aside>
    );
}
