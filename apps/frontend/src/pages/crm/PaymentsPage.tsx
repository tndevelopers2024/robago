// src/pages/crm/PaymentsPage.tsx — every school order and where its money stands: ordered, received, pending, and who
// to chase next. Filter by state / district / status, open a school to log a payment, export as PDF or Excel.
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarClock, Download, FileSpreadsheet, FileText, Search, Wallet, X } from "lucide-react";
import { Popover } from "radix-ui";
import { toast } from "sonner";
import { districtsOf, roleLabel, SOUTH_STATES, type OrderOverviewDTO, type OrderPayStatus, type SouthState } from "@robago/shared";
import Aurora from "@/components/dashboard/Aurora";
import GlassCard from "@/components/dashboard/GlassCard";
import SheetGrid, { type SheetColumn } from "@/components/sheet/SheetGrid";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/AuthProvider";
import { money, niceDate, todayIso } from "@/lib/accounts/format";
import { downloadPaymentsReport } from "@/lib/crm/exportFiles";
import { PAY_STATUS, followUpDue, isOverdue, orderTotals } from "@/lib/crm/payments";
import { usePaymentsOverview } from "@/lib/crm/store";
import { cn } from "@/lib/utils";

type StatusFilter = "all" | "pending" | OrderPayStatus;
const STATUS_CHIPS: [StatusFilter, string][] = [
    ["all", "All"],
    ["pending", "Money pending"],
    ["unpaid", "Nothing received"],
    ["partial", "Part paid"],
    ["paid", "Fully paid"],
    ["cancelled", "Cancelled"],
];
const selectCls =
    "h-10 rounded-xl border border-white/80 bg-white/75 px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30";

export default function PaymentsPage() {
    const q = usePaymentsOverview();
    const navigate = useNavigate();
    const { user } = useAuth();
    const orders = useMemo(() => q.data ?? [], [q.data]);
    const today = todayIso();

    const [state, setState] = useState<SouthState | "">("");
    const [district, setDistrict] = useState("");
    const [status, setStatus] = useState<StatusFilter>("all");
    const [dueOnly, setDueOnly] = useState(false);
    const [query, setQuery] = useState("");

    const visible = useMemo(() => {
        const needle = query.trim().toLowerCase();
        return orders.filter(
            (o) =>
                (!state || o.school.state === state) &&
                (!district || o.school.district === district) &&
                (status === "all" || (status === "pending" ? o.status !== "cancelled" && o.balance > 0 : o.status === status)) &&
                (!dueOnly || (o.status !== "cancelled" && o.balance > 0 && followUpDue(o, today))) &&
                (!needle || `${o.school.name} ${o.school.district} ${o.title}`.toLowerCase().includes(needle)),
        );
    }, [orders, state, district, status, dueOnly, query, today]);

    const totals = useMemo(() => orderTotals(visible), [visible]);
    const dueCount = useMemo(() => visible.filter((o) => o.status !== "cancelled" && o.balance > 0 && followUpDue(o, today)).length, [visible, today]);
    const overdueCount = useMemo(() => visible.filter((o) => isOverdue(o, today)).length, [visible, today]);
    const filterNote = [
        state,
        district,
        status !== "all" ? STATUS_CHIPS.find(([id]) => id === status)?.[1] : "",
        dueOnly ? "follow-ups due" : "",
        query.trim() ? `search "${query.trim()}"` : "",
    ]
        .filter(Boolean)
        .join(" · ");

    const exportAs = async (kind: "pdf" | "xlsx") => {
        if (!visible.length) return toast.error("There's nothing to export in this list.");
        try {
            await downloadPaymentsReport(kind, visible, filterNote, user ? { name: user.name, role: roleLabel(user.role) } : null);
        } catch {
            toast.error("Couldn't create the file. Please try again.");
        }
    };

    const columns = useMemo<SheetColumn<OrderOverviewDTO>[]>(
        () => [
            {
                id: "school",
                label: "School",
                header: "School",
                subHeader: "click a row to open",
                width: 240,
                sticky: true,
                getValue: (o) => o.school.name,
                render: (o) => <span className="font-semibold">{o.school.name}</span>,
                footer: (rows) => <span className="text-muted-foreground">Total · {rows.length} orders</span>,
            },
            {
                id: "district",
                label: "District",
                header: "District",
                width: 150,
                getValue: (o) => o.school.district,
                render: (o) => (
                    <span className="text-muted-foreground">
                        {o.school.district}
                        {o.school.state !== "Tamil Nadu" && <span className="text-xs"> · {o.school.state}</span>}
                    </span>
                ),
            },
            {
                id: "order",
                label: "Order",
                header: "Order",
                width: 210,
                getValue: (o) => o.title,
                render: (o) => <span className={cn(o.status === "cancelled" && "text-muted-foreground line-through")}>{o.title}</span>,
            },
            { id: "date", label: "Order date", header: "Order date", width: 120, getValue: (o) => o.orderDate, render: (o) => <span>{niceDate(o.orderDate)}</span> },
            {
                id: "amount",
                label: "Order value",
                header: "Order value",
                width: 130,
                align: "right",
                getValue: (o) => o.amount,
                render: (o) => <span className="font-medium">{money(o.amount)}</span>,
                footer: (rows) => money(orderTotals(rows).ordered),
            },
            {
                id: "paid",
                label: "Received",
                header: "Received",
                width: 130,
                align: "right",
                getValue: (o) => o.paid,
                render: (o) => <span className="font-medium text-success">{o.paid ? money(o.paid) : ""}</span>,
                footer: (rows) => money(orderTotals(rows).received),
            },
            {
                id: "balance",
                label: "Pending",
                header: "Pending",
                width: 130,
                align: "right",
                getValue: (o) => o.balance,
                render: (o) => <span className={cn("font-bold", o.balance > 0 ? "text-warning" : "text-muted-foreground")}>{o.status === "cancelled" ? "" : money(o.balance)}</span>,
                cellClassName: (o) => (o.status !== "cancelled" && o.balance > 0 ? "bg-warning-soft/40" : undefined),
                footer: (rows) => money(orderTotals(rows).pending),
            },
            {
                id: "last",
                label: "Last payment",
                header: "Last payment",
                width: 130,
                getValue: (o) => o.lastPayment?.date ?? "",
                render: (o) => <span className="text-muted-foreground">{o.lastPayment ? niceDate(o.lastPayment.date) : ""}</span>,
            },
            {
                id: "follow",
                label: "Next follow-up",
                header: "Next follow-up",
                width: 140,
                getValue: (o) => o.nextFollowUp,
                render: (o) => (o.nextFollowUp ? <span className={cn("font-medium", followUpDue(o, today) ? "text-destructive" : "text-foreground")}>{niceDate(o.nextFollowUp)}</span> : null),
                cellClassName: (o) => (o.nextFollowUp && followUpDue(o, today) ? "bg-danger-soft/60" : undefined),
            },
            {
                id: "due",
                label: "Full payment by",
                header: "Due by",
                width: 120,
                getValue: (o) => o.dueDate,
                render: (o) => (o.dueDate ? <span className={cn(isOverdue(o, today) && "font-semibold text-destructive")}>{niceDate(o.dueDate)}</span> : null),
            },
            {
                id: "status",
                label: "Status",
                header: "Status",
                width: 150,
                getValue: (o) => PAY_STATUS[o.status].label,
                getNumber: () => null,
                render: (o) => <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-semibold", PAY_STATUS[o.status].chip)}>{PAY_STATUS[o.status].label}</span>,
            },
        ],
        [today],
    );

    if (q.isPending) {
        return (
            <div className="space-y-3 p-5">
                <Skeleton className="h-24 w-full rounded-3xl" />
                <Skeleton className="h-96 w-full rounded-3xl" />
            </div>
        );
    }

    const anyFilter = Boolean(state || district || status !== "all" || dueOnly || query);
    return (
        <div className="relative isolate min-h-full">
            <Aurora />
            <div className="w-full space-y-3 px-3 py-3 sm:space-y-4 sm:px-5 sm:py-5">
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <Tile label="Total ordered" value={money(totals.ordered)} sub={`${totals.count} order${totals.count === 1 ? "" : "s"}`} />
                    <Tile label="Received so far" value={money(totals.received)} tone="good" sub={totals.ordered ? `${Math.round((totals.received / totals.ordered) * 100)}% of the orders` : ""} />
                    <Tile label="Still pending" value={money(totals.pending)} tone="warn" sub={overdueCount ? `${overdueCount} past the expected date` : "to collect"} />
                    <Tile
                        label="Follow-ups due"
                        value={String(dueCount)}
                        tone={dueCount ? "bad" : undefined}
                        sub={dueCount ? "tap to show only these" : "nothing waiting"}
                        onClick={() => setDueOnly((d) => !d)}
                        icon={CalendarClock}
                    />
                </div>

                <GlassCard className="space-y-3 p-3 sm:p-4">
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="relative min-w-0 flex-1 sm:max-w-sm">
                            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-primary" />
                            <input
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder="Search school or order…"
                                aria-label="Search"
                                className={cn(selectCls, "w-full pr-9 pl-10")}
                            />
                            {query && (
                                <button aria-label="Clear search" onClick={() => setQuery("")} className="absolute top-1/2 right-2.5 grid size-6 -translate-y-1/2 place-items-center rounded-full bg-muted text-muted-foreground">
                                    <X className="size-3.5" />
                                </button>
                            )}
                        </div>
                        <select
                            className={selectCls}
                            value={state}
                            aria-label="State"
                            onChange={(e) => {
                                setState(e.target.value as SouthState | "");
                                setDistrict("");
                            }}
                        >
                            <option value="">All states</option>
                            {SOUTH_STATES.map((s) => (
                                <option key={s} value={s}>
                                    {s}
                                </option>
                            ))}
                        </select>
                        <select className={selectCls} value={district} aria-label="District" onChange={(e) => setDistrict(e.target.value)} disabled={!state}>
                            <option value="">{state ? "All districts" : "Pick a state first"}</option>
                            {state && districtsOf(state).map((d) => <option key={d} value={d}>{d}</option>)}
                        </select>
                        {anyFilter && (
                            <Button variant="ghost" size="sm" onClick={() => { setState(""); setDistrict(""); setStatus("all"); setDueOnly(false); setQuery(""); }}>
                                Clear filters
                            </Button>
                        )}
                        <Popover.Root>
                            <Popover.Trigger asChild>
                                <Button variant="outline" className="ml-auto h-10 gap-1.5 rounded-xl" aria-label="Export payments">
                                    <Download /> <span className="hidden sm:inline">Export</span>
                                </Button>
                            </Popover.Trigger>
                            <Popover.Portal>
                                <Popover.Content align="end" sideOffset={6} className="z-50 w-60 rounded-2xl border bg-popover p-2 shadow-xl">
                                    <p className="px-3 pt-1.5 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Download this list</p>
                                    <button onClick={() => void exportAs("pdf")} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm hover:bg-muted">
                                        <FileText className="size-4 text-muted-foreground" /> PDF
                                    </button>
                                    <button onClick={() => void exportAs("xlsx")} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm hover:bg-muted">
                                        <FileSpreadsheet className="size-4 text-muted-foreground" /> Excel (.xlsx)
                                    </button>
                                </Popover.Content>
                            </Popover.Portal>
                        </Popover.Root>
                    </div>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Payment status">
                        {STATUS_CHIPS.map(([id, label]) => (
                            <button
                                key={id}
                                type="button"
                                aria-pressed={status === id}
                                onClick={() => setStatus(id)}
                                className={cn("rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors", status === id ? "bg-primary text-primary-foreground" : "bg-white/70 text-muted-foreground ring-1 ring-white/80 hover:text-foreground")}
                            >
                                {label}
                            </button>
                        ))}
                        {dueOnly && (
                            <button type="button" onClick={() => setDueOnly(false)} className="flex items-center gap-1 rounded-full bg-destructive/10 px-3.5 py-1.5 text-xs font-semibold text-destructive">
                                Follow-ups due <X className="size-3" />
                            </button>
                        )}
                    </div>
                </GlassCard>

                {orders.length === 0 ? (
                    <GlassCard className="grid place-items-center px-6 py-14 text-center">
                        <span className="grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
                            <Wallet className="size-7" />
                        </span>
                        <h2 className="mt-4 text-xl font-semibold">No orders logged yet</h2>
                        <p className="mt-1 max-w-md text-sm text-muted-foreground">
                            When a school confirms an order, open it under Client visits → Schools and choose “Add order”. Then record the advance and
                            every payment, and follow them up here.
                        </p>
                        <Button className="mt-5" onClick={() => navigate("/crm/schools")}>Go to Schools</Button>
                    </GlassCard>
                ) : (
                    <SheetGrid
                        rows={visible}
                        columns={columns}
                        getRowId={(o) => o.id}
                        onCellClick={(o) => navigate(`/crm/schools?school=${o.school.id}&tab=orders`)}
                        formatStat={money}
                        emptyMessage="No orders match these filters."
                        storageKey="crm-payments-sheet"
                    />
                )}
            </div>
        </div>
    );
}

function Tile({ label, value, sub, tone, onClick, icon: Icon }: { label: string; value: string; sub?: string; tone?: "good" | "warn" | "bad"; onClick?: () => void; icon?: typeof Wallet }) {
    return (
        <GlassCard
            lift={Boolean(onClick)}
            className={cn("p-4", onClick && "cursor-pointer", tone === "bad" && "ring-1 ring-destructive/30")}
            role={onClick ? "button" : undefined}
            tabIndex={onClick ? 0 : undefined}
            onClick={onClick}
            onKeyDown={(e) => e.key === "Enter" && onClick?.()}
        >
            <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-muted-foreground">{label}</p>
                {Icon && <Icon className="size-4 text-muted-foreground" />}
            </div>
            <p className={cn("mt-1 truncate text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl", tone === "good" && "text-success", tone === "warn" && "text-warning", tone === "bad" && "text-destructive")}>{value}</p>
            {sub && <p className="mt-0.5 truncate text-xs text-muted-foreground">{sub}</p>}
        </GlassCard>
    );
}
