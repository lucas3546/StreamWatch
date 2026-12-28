import Navbar from "../components/header/Navbar";
import Sidebar from "../components/sidebar/Sidebar";
import { useUiStore } from "../stores/uiStore";
import { Outlet } from "react-router";
import { useState } from "react";
import { useDesktopLayout } from "../hooks/useDesktopLayout";

export default function DefaultLayout() {
  const isDesktop = useDesktopLayout();
  const { isSidebarOpen: desktopSidebarOpen, setSidebarOpen: setDesktopSidebarOpen } = useUiStore();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const isSidebarOpen = isDesktop ? desktopSidebarOpen : mobileSidebarOpen;
  const setSidebarOpen = isDesktop ? setDesktopSidebarOpen : setMobileSidebarOpen;

  return (
    <div className="app-layout">
      {/* Navbar */}
      <Navbar setSidebarOpen={setSidebarOpen}></Navbar>

      <div className="flex flex-row overflow-y-auto">
        {/* Sidebar */}
        <Sidebar
          sidebarIsOpen={isSidebarOpen}
          setSidebarOpen={setSidebarOpen}
        ></Sidebar>

        {/* Contenido principal */}
        <main className="min-w-0 flex-1 md:h-[calc(100dvh-56px)] overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
