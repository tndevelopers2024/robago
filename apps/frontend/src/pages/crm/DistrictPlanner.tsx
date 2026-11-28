// src/pages/crm/DistrictPlanner.tsx — plan the travel: pick a state (Tamil Nadu first), see how many of its districts we
// have covered and how many are still to go, star the important ones, and see the counts for every single district.
import { useMemo, useState } from "react";
import { BadgeCheck, ChevronDown, Compass, Landmark, MapPin, Star } from "lucide-react";
import { SOUTH_STATES, type SouthState } from "@robago/shared";
import GlassCard from "@/components/dashboard/GlassCard";
import { districtVisited, type DistrictInfo, type StateSummary } from "@/lib/crm/districts";
import { cn } from "@/lib/utils";

type Show = "all" | "togo" | "visited" | "important";

interface Props {
    state: SouthState;
    onState: (s: SouthState) => void;
    /** One summary per state, for the state tabs. */
    summaries: Record<SouthState, StateSummary>;
    /** Every district of the selected state. */
    infos: DistrictInfo[];
    district: string;
    onPickDistrict: (name: string) => void;
    onToggleImportant: (name: string, important: boolean) => void;
    open: boolean;
    onToggleOpen: () => void;
}

export default function DistrictPlanner({
    state,
    onState,
    summaries,
    infos,
    district,
    onPickDistrict,
    onToggleImportant,
    open,
    onToggleOpen,
}: Props) {
    const [show, setShow] = useState<Show>("all");
    const sum = summaries[state];

    const chips: [Show, string, number][] = [
        ["all", "All districts", sum.districts],
        ["togo", "Still to go", sum.toGo],
        ["visited", "Visited", sum.visited],
        ["important", "Important", sum.important],
    ];
    const rows = useMemo(
        () =>
            infos
                .filter(
                    (d) =>
                        show === "all" ||
                        (show === "togo" && !districtVisited(d)) ||
                        (show === "visited" && districtVisited(d)) ||
                        (show === "important" && d.important),
                )
                // Important first, then the ones with most schools met, then A–Z.
                .sort(
                    (a, b) =>
                        Number(b.important) - Number(a.important) ||
                        b.visited - a.visited ||
                        b.prospects - a.prospects ||
                        a.name.localeCompare(b.name),
                ),
        [infos, show],
    );

    return (
        <GlassCard className="space-y-3 p-3 sm:p-4">
            {/* ---- states: Tamil Nadu first ---- */}
            <div className="flex max-w-full gap-1 overflow-x-auto rounded-2xl bg-white/60 p-1 ring-1 ring-white/80" role="group" aria-label="State">
                {SOUTH_STATES.map((s, i) => {
                    const on = s === state;
                    const t = summaries[s];
                    return (
                        <button
                            key={s}
                            type="button"
                            aria-pressed={on}
                            onClick={() => onState(s)}
                            className={cn(
                                "flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold whitespace-nowrap transition-all",
                                on ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                            )}
                        >
                            {i === 0 && <Landmark className="size-3.5" aria-hidden />}
                            {s}
                            <span className={cn("rounded-full px-1.5 py-0.5 text-[11px] font-medium tabular-nums", on ? "bg-white/25" : "bg-muted")}>
                                {t.visited}/{t.districts}
                            </span>
                        </button>
                    );
                })}
            </div>

            {/* ---- the picture for the selected state ---- */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Stat icon={MapPin} label="Districts" value={sum.districts} sub={`in ${state}`} />
                <Stat
                    icon={Star}
                    label="Important"
                    value={sum.important}
                    sub={sum.important ? `${sum.importantVisited} visited · ${sum.importantToGo} to go` : "star the ones that matter"}
                    tone="amber"
                />
                <Stat
                    icon={BadgeCheck}
                    label="Visited"
                    value={sum.visited}
                    sub={`${sum.schoolsVisited} school${sum.schoolsVisited === 1 ? "" : "s"} met`}
                    tone="green"
                />
                <Stat
                    icon={Compass}
                    label="Still to go"
                    value={sum.toGo}
                    sub={sum.importantToGo ? `${sum.importantToGo} of them important` : "districts not visited yet"}
                    tone="brand"
                />
            </div>

            {/* ---- every district, with its own counts ---- */}
            <button
                type="button"
                onClick={onToggleOpen}
                aria-expanded={open}
                className="flex w-full items-center justify-between gap-2 rounded-xl px-1 py-1 text-left text-sm font-semibold text-primary"
            >
                <span>{open ? "Hide" : "Show"} all {sum.districts} districts of {state}</span>
                <ChevronDown className={cn("size-4 transition-transform duration-300", open && "rotate-180")} />
            </button>
            {open && (
                <div className="space-y-3">
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Which districts to show">
                        {chips.map(([id, label, n]) => (
                            <button
                                key={id}
                                type="button"
                                aria-pressed={show === id}
                                onClick={() => setShow(id)}
                                className={cn(
                                    "rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                                    show === id ? "bg-primary text-primary-foreground" : "bg-white/70 text-muted-foreground ring-1 ring-white/80 hover:text-foreground",
                                )}
                            >
                                {label} <span className="tabular-nums opacity-80">{n}</span>
                            </button>
                        ))}
                    </div>
                    {rows.length === 0 ? (
                        <p className="rounded-2xl border border-dashed px-4 py-5 text-center text-sm text-muted-foreground">
                            {show === "important" ? "No district starred yet — tap the star on a district." : "Nothing in this group."}
                        </p>
                    ) : (
                        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                            {rows.map((d) => {
                                const seen = districtVisited(d);
                                return (
                                    <li key={d.name} className={cn("glass-soft flex items-stretch overflow-hidden rounded-2xl", district === d.name && "ring-2 ring-primary")}>
                                        <button type="button" onClick={() => onPickDistrict(d.name)} className="min-w-0 flex-1 px-3 py-2 text-left">
                                            <span className="flex items-center gap-1.5">
                                                <span className="truncate text-sm font-semibold">{d.name}</span>
                                                <span
                                                    className={cn(
                                                        "shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase",
                                                        seen ? "bg-success/10 text-success" : "bg-primary/10 text-primary",
                                                    )}
                                                >
                                                    {seen ? "Visited" : "To go"}
                                                </span>
                                            </span>
                                            <span className="mt-0.5 block text-xs text-muted-foreground tabular-nums">
                                                {d.visited} visited · {d.prospects} to approach
                                                {d.confirmed > 0 && <span className="text-success"> · {d.confirmed} ordered</span>}
                                            </span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => onToggleImportant(d.name, !d.important)}
                                            aria-pressed={d.important}
                                            aria-label={d.important ? `Remove ${d.name} from important` : `Mark ${d.name} as important`}
                                            title={d.important ? "Important — tap to remove" : "Mark as important"}
                                            className="grid w-10 shrink-0 place-items-center text-muted-foreground transition-colors hover:text-amber-500"
                                        >
                                            <Star className={cn("size-4.5", d.important && "fill-amber-400 text-amber-500")} />
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
            )}
        </GlassCard>
    );
}

const TONES = {
    ink: "bg-slate-700/10 text-slate-700",
    amber: "bg-amber-500/15 text-amber-600",
    green: "bg-success/10 text-success",
    brand: "bg-primary text-white shadow-md shadow-primary/30",
} as const;

function Stat({ icon: Icon, label, value, sub, tone = "ink" }: { icon: typeof MapPin; label: string; value: number; sub: string; tone?: keyof typeof TONES }) {
    return (
        <div className="min-w-0 rounded-2xl bg-white/60 p-3 ring-1 ring-white/80">
            <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-muted-foreground">{label}</p>
                <span className={cn("grid size-7 place-items-center rounded-lg", TONES[tone])}>
                    <Icon className="size-3.5" />
                </span>
            </div>
            <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">{value}</p>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{sub}</p>
        </div>
    );
}
