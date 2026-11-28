// src/layouts/AppLayout.tsx
import { useEffect, useState } from "react";
import AppSidebar from "@/components/AppSidebar";
import AppHeader from "@/components/app-header";
import BottomNav from "@/components/layout/BottomNav";
import DemoBanner from "@/components/layout/DemoBanner";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Outlet } from "react-router-dom";
import { useAuth } from "@/context/AuthProvider";
import { prefetchCommonData } from "@/lib/prefetch";
import { preloadRoutes } from "@/routes/preload";

const AppLayout = () => {
    // Wide desktops start with the full sidebar; tablets start with the slim icon rail.
    const [defaultOpen] = useState(() => typeof window === "undefined" || window.innerWidth >= 1280);
    const { can } = useAuth();

    // Once the screen you asked for is up, quietly get the other pages (their code and their data) ready, so moving around
    // the app never shows a loading placeholder. Waits for an idle moment so it can't slow down what you are looking at.
    useEffect(() => {
        const run = () => {
            void preloadRoutes();
            prefetchCommonData(can);
        };
        // Safari has no requestIdleCallback; a short timer does the same job there.
        const hasIdle = typeof window.requestIdleCallback === "function";
        const handle = hasIdle ? window.requestIdleCallback(run, { timeout: 2500 }) : window.setTimeout(run, 800);
        return () => {
            if (hasIdle) window.cancelIdleCallback(handle);
            else window.clearTimeout(handle);
        };
        // `can` changes only when the signed-in person does.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <SidebarProvider defaultOpen={defaultOpen}>
            <AppSidebar />
            <SidebarInset className="h-dvh min-w-0 overflow-hidden bg-[radial-gradient(60rem_30rem_at_100%_-10%,oklch(0.9_0.06_225/0.5),transparent),var(--background)]">
                <DemoBanner />
                <AppHeader />
                <main className="scrollbar-thin min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-20 md:pb-0">
                    <Outlet />
                </main>
                <BottomNav />
            </SidebarInset>
        </SidebarProvider>
    );
};

export default AppLayout;
