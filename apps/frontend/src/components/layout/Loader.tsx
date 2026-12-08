// The one loading indicator used everywhere: a spinner with a word, so it is clear the app is working.
import { useEffect, useRef, useState } from "react";
import { useIsFetching } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";

export function Spinner({ label = "Loading…" }: { label?: string }) {
    return (
        <div
            role="status"
            className="flex items-center gap-3 rounded-2xl border bg-card px-6 py-4 text-sm font-semibold shadow-xl"
        >
            <Loader2 className="size-6 animate-spin text-primary" />
            {label}
        </div>
    );
}

/** Long enough to be seen, so a quick page change doesn't just flicker. */
const MIN_MS = 500;

interface Router {
    state: { location: { pathname: string } };
    subscribe: (fn: (state: { location: { pathname: string }; navigation: { location?: unknown } }) => void) => () => void;
}

/**
 * Shows from the moment you move to another page until that page's data has arrived. It listens to the router itself,
 * which knows about the move before the new page is ready to draw.
 */
export default function PageLoader({ router }: { router: Router }) {
    const [move, setMove] = useState(0);
    const [active, setActive] = useState(true);
    const [minDone, setMinDone] = useState(false);
    const path = useRef(router.state.location.pathname);
    // Requests that have nothing to show yet (background refreshes of data already on screen don't count).
    const waiting = useIsFetching({ predicate: (q) => q.state.data === undefined });

    useEffect(
        () =>
            router.subscribe((state) => {
                if (state.location.pathname === path.current) return;
                path.current = state.location.pathname;
                setActive(true);
                setMinDone(false);
                setMove((n) => n + 1);
            }),
        [router],
    );
    useEffect(() => {
        const t = window.setTimeout(() => setMinDone(true), MIN_MS);
        return () => window.clearTimeout(t);
    }, [move]);
    useEffect(() => {
        if (active && minDone && waiting === 0) setActive(false);
    }, [active, minDone, waiting]);

    if (!active) return null;
    return (
        <div className="pointer-events-none fixed inset-0 z-[100] grid place-items-center bg-background/40">
            <Spinner />
        </div>
    );
}
