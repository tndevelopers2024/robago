// src/layouts/RootLayout.tsx
import { Suspense } from "react";
import { AuthProvider } from "@/context/AuthProvider";
import PageFallback from "@/components/layout/PageFallback";
import { Outlet } from "react-router-dom";

const RootLayout = () => {
    return (
        <AuthProvider>
            {/*
              ONE loading boundary for the whole app, high above every page. Because it is already on screen when you move
              between pages, React keeps showing the page you are on until the next one is fully ready, instead of tearing
              it down for a loading placeholder (the blink). It only shows on the very first load.
            */}
            <Suspense fallback={<PageFallback />}>
                <Outlet />
            </Suspense>
        </AuthProvider>
    );
};

export default RootLayout;
