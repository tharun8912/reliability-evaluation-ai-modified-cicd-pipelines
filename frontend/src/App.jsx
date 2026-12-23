import AuthGate from "./components/AuthGate";
import { lazy, Suspense } from "react";
import { Routes, Route } from "react-router-dom";
import Sidebar from "./components/layout/Sidebar";

const Dashboard = lazy(() => import("./pages/Dashboard"));
const Evaluate = lazy(() => import("./pages/Evaluate"));
const Compare = lazy(() => import("./pages/Compare"));
const AIPipeline = lazy(() => import("./pages/AIPipeline"));
const Security = lazy(() => import("./pages/Security"));
const Execution = lazy(() => import("./pages/Execution"));
const History = lazy(() => import("./pages/History"));
const Settings = lazy(() => import("./pages/Settings"));

function Workspace({ repositoryPanel }) {
    return (
        <div className="flex min-h-0 flex-1 overflow-hidden bg-slate-950 text-slate-100">
            <Sidebar />

            <main className="min-h-0 min-w-0 flex-1 overflow-y-auto">
                <Suspense fallback={
                    <div className="p-8 text-slate-400">
                        Loading module...
                    </div>
                }>
                    <Routes>
                        <Route path="/" element={<Dashboard repositoryPanel={repositoryPanel} />} />
                        <Route path="/evaluate" element={<Evaluate />} />
                        <Route path="/compare" element={<Compare />} />

                        <Route path="/generate" element={
                            <AIPipeline key="generate" mode="generate" />
                        } />

                        <Route path="/correct" element={
                            <AIPipeline key="correct" mode="correct" />
                        } />

                        <Route path="/security" element={<Security />} />
                        <Route path="/execution" element={<Execution />} />
                        <Route path="/history" element={<History />} />
                        <Route path="/settings" element={<Settings />} />

                        <Route path="*" element={
                            <div className="p-8">Page Not Found</div>
                        } />
                    </Routes>
                </Suspense>
            </main>
        </div>
    );
}
export default function App() {
    return (
        <AuthGate>
            {repositoryPanel => <Workspace repositoryPanel={repositoryPanel} />}
        </AuthGate>
    );
}