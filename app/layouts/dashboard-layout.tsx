import { Outlet } from "react-router";

import { DashboardHeader } from "../components/dashboard-header";
import { Sidebar } from "../components/sidebar";

export default function DashboardLayout() {
  return (
    <div className="grid min-h-dvh content-start md:grid-cols-[258px_minmax(0,1fr)] md:content-stretch">
      <Sidebar />
      <div className="min-w-0">
        <DashboardHeader />
        <main className="px-5 py-4">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
