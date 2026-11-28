// src/components/shared/DetailDialog.tsx — the big pop-up used for "everything about one thing" (a school, an account,
// an employee). A fixed header up top, a row of tabs, and a body where only the ACTIVE tab shows — so there is never one
// long page to scroll through. On phones it fills the screen.
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface ShellProps {
    open: boolean;
    onClose: () => void;
    /** Read aloud by screen readers (the visible heading lives in the header you pass in). */
    title: string;
    description: string;
    children: ReactNode;
}

export function DetailDialog({ open, onClose, title, description, children }: ShellProps) {
    return (
        <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
            <DialogContent
                // The close button sits on the dark header, so it is drawn in white.
                className={cn(
                    "flex h-[min(92dvh,54rem)] w-full flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-5xl",
                    "[&>button]:top-4 [&>button]:right-4 [&>button]:z-20 [&>button]:text-white [&>button]:opacity-80",
                    "max-sm:top-0 max-sm:left-0 max-sm:h-dvh max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none max-sm:border-0",
                )}
            >
                <DialogTitle className="sr-only">{title}</DialogTitle>
                <DialogDescription className="sr-only">{description}</DialogDescription>
                {children}
            </DialogContent>
        </Dialog>
    );
}

export interface DetailTab {
    id: string;
    label: string;
    icon?: LucideIcon;
    /** A small count or note next to the label, e.g. the number of visits. */
    badge?: ReactNode;
    /** Draws attention (a dot) — e.g. a payment follow-up is due. */
    alert?: boolean;
    content: ReactNode;
}

interface TabsProps {
    header: ReactNode;
    tabs: DetailTab[];
    /** Which tab to open first (falls back to the first one). */
    initialTab?: string;
}

export function DetailTabs({ header, tabs, initialTab }: TabsProps) {
    const base = useId();
    const [active, setActive] = useState(() => (tabs.some((t) => t.id === initialTab) ? (initialTab as string) : (tabs[0]?.id ?? "")));
    const bodyRef = useRef<HTMLDivElement>(null);
    const current = tabs.find((t) => t.id === active) ?? tabs[0];
    if (!current) return null;

    const select = (id: string) => {
        setActive(id);
        bodyRef.current?.scrollTo({ top: 0 }); // a new tab always starts at its top
    };
    const onKey = (e: KeyboardEvent, i: number) => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        e.preventDefault();
        const next = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
        if (next) {
            select(next.id);
            document.getElementById(`${base}-tab-${next.id}`)?.focus();
        }
    };

    return (
        <div className="flex min-h-0 flex-1 flex-col">
            <div className="shrink-0">{header}</div>
            <div role="tablist" aria-label="Sections" className="scrollbar-none flex shrink-0 gap-1 overflow-x-auto border-b bg-background px-3 sm:px-5">
                {tabs.map((t, i) => {
                    const on = t.id === current.id;
                    return (
                        <button
                            key={t.id}
                            id={`${base}-tab-${t.id}`}
                            role="tab"
                            type="button"
                            aria-selected={on}
                            aria-controls={`${base}-panel`}
                            tabIndex={on ? 0 : -1}
                            onClick={() => select(t.id)}
                            onKeyDown={(e) => onKey(e, i)}
                            className={cn(
                                "relative flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-3 text-sm font-semibold whitespace-nowrap transition-colors",
                                on ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground",
                            )}
                        >
                            {t.icon && <t.icon className="size-4" aria-hidden />}
                            {t.label}
                            {t.badge !== undefined && t.badge !== null && t.badge !== "" && (
                                <span className={cn("rounded-full px-1.5 py-0.5 text-[11px] font-medium tabular-nums", on ? "bg-primary/10" : "bg-muted")}>{t.badge}</span>
                            )}
                            {t.alert && <span className="size-2 rounded-full bg-destructive" aria-label="needs attention" />}
                        </button>
                    );
                })}
            </div>
            <div
                ref={bodyRef}
                id={`${base}-panel`}
                role="tabpanel"
                aria-labelledby={`${base}-tab-${current.id}`}
                className="min-h-0 flex-1 overflow-y-auto bg-muted/20 px-4 py-5 sm:px-6"
            >
                {current.content}
            </div>
        </div>
    );
}
