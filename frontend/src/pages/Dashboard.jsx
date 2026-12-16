import DashboardOverview from "./DashboardOverview";
import RepositoryMonitor from "../components/dashboard/RepositoryMonitor";

export default function Dashboard() {
    return (
        <>
            <DashboardOverview />
            <RepositoryMonitor />
        </>
    );
}
