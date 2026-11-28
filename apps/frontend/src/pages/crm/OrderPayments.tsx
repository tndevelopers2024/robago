// src/pages/crm/OrderPayments.tsx — a school's orders and every payment against them: the advance, each later
// payment, the follow-up calls in between, who logged what, and what is still pending.
import { useEffect, useRef, useState } from "react";
import { ArrowDownLeft, CalendarClock, ChevronDown, Download, FileSpreadsheet, FileText, MessageSquareText, Pencil, Plus, Undo2 } from "lucide-react";
import { Popover } from "radix-ui";
import { toast } from "sonner";
import { roleLabel, type OrderEntryDTO, type OrderEntryKind, type SchoolDTO, type SchoolOrderDTO } from "@robago/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/context/AuthProvider";
import { ago, money, niceDate, todayIso } from "@/lib/accounts/format";
import { getErrorMessage } from "@/lib/errors";
import { crmActions } from "@/lib/crm/store";
import { downloadSchoolPayments } from "@/lib/crm/exportFiles";
import { ENTRY_LABEL, METHOD_LABEL, PAY_STATUS, followUpDue, isOverdue, ledgerRows, orderTotals } from "@/lib/crm/payments";
import { cn } from "@/lib/utils";
import { ActorChip } from "@/pages/accounts/accountsUi";
import EntryDialog from "./EntryDialog";
import OrderDialog from "./OrderDialog";

export default function OrderPayments({ school, orders }: { school: SchoolDTO; orders: SchoolOrderDTO[] }) {
    const { user } = useAuth();
    const [orderForm, setOrderForm] = useState<{ open: boolean; order: SchoolOrderDTO | null }>({ open: false, order: null });
    const [entry, setEntry] = useState<{ order: SchoolOrderDTO; kind: OrderEntryKind } | null>(null);
    const t = orderTotals(orders);
    const today = todayIso();
    // One order open at a time keeps the tab tidy however many orders there are. The one that needs attention opens first.
    const firstOpen = () => (orders.find((o) => o.status !== "cancelled" && o.balance > 0) ?? orders[0])?.id ?? null;
    const [expanded, setExpanded] = useState<string | null>(firstOpen);
    const count = useRef(orders.length);
    useEffect(() => {
        // A newly added order opens by itself.
        if (orders.length > count.current && orders[0]) setExpanded(orders[0].id);
        count.current = orders.length;
    }, [orders]);

    const exportAs = async (kind: "pdf" | "xlsx") => {
        try {
            await downloadSchoolPayments(kind, school, orders, user ? { name: user.name, role: roleLabel(user.role) } : null);
        } catch {
            toast.error("Couldn't create the file. Please try again.");
        }
    };

    return (
        <section aria-label="Orders and payments" className="space-y-3">
            <div className="flex flex-wrap items-center justify-end gap-2">
                <div className="flex gap-2">
                    {orders.length > 0 && (
                        <Popover.Root>
                            <Popover.Trigger asChild>
                                <Button size="sm" variant="outline" className="gap-1.5" aria-label="Export payment statement">
                                    <Download className="size-3.5" /> Export
                                </Button>
                            </Popover.Trigger>
                            <Popover.Portal>
                                <Popover.Content align="end" sideOffset={6} className="z-[70] w-56 rounded-2xl border bg-popover p-2 text-popover-foreground shadow-xl">
                                    <p className="px-3 pt-1.5 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Payment statement</p>
                                    <button onClick={() => void exportAs("pdf")} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm hover:bg-muted">
                                        <FileText className="size-4 text-muted-foreground" /> PDF
                                    </button>
                                    <button onClick={() => void exportAs("xlsx")} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm hover:bg-muted">
                                        <FileSpreadsheet className="size-4 text-muted-foreground" /> Excel (.xlsx)
                                    </button>
                                </Popover.Content>
                            </Popover.Portal>
                        </Popover.Root>
                    )}
                    <Button size="sm" className="gap-1.5" onClick={() => setOrderForm({ open: true, order: null })}>
                        <Plus className="size-3.5" /> Add order
                    </Button>
                </div>
            </div>

            {orders.length === 0 ? (
                <p className="rounded-2xl border border-dashed px-4 py-5 text-center text-sm text-muted-foreground">
                    No order logged yet. When {school.name} confirms an order, add it here — then record the advance and every
                    payment that follows.
                </p>
            ) : (
                <>
                    <div className="grid grid-cols-3 gap-2">
                        <Tile label="Ordered" value={money(t.ordered)} />
                        <Tile label="Received" value={money(t.received)} tone="good" />
                        <Tile label="Pending" value={money(t.pending)} tone={t.pending > 0 ? "warn" : "good"} />
                    </div>
                    <ul className="space-y-3">
                        {orders.map((o) => (
                            <OrderCard
                                key={o.id}
                                order={o}
                                today={today}
                                expanded={expanded === o.id}
                                onToggle={() => setExpanded((cur) => (cur === o.id ? null : o.id))}
                                onLog={(kind) => setEntry({ order: o, kind })}
                                onEdit={() => setOrderForm({ open: true, order: o })}
                            />
                        ))}
                    </ul>
                </>
            )}

            <OrderDialog
                open={orderForm.open}
                schoolId={school.id}
                schoolName={school.name}
                order={orderForm.order}
                onOpenChange={(o) => setOrderForm((f) => ({ ...f, open: o }))}
            />
            <EntryDialog order={entry ? (orders.find((x) => x.id === entry.order.id) ?? entry.order) : null} schoolName={school.name} initialKind={entry?.kind ?? "payment"} onClose={() => setEntry(null)} />
        </section>
    );
}

function Tile({ label, value, tone }: { label: string; value: string; tone?: "good" | "warn" }) {
    return (
        <div className="min-w-0 rounded-xl bg-muted/50 p-3">
            <p className="truncate text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">{label}</p>
            <p className={cn("font-heading mt-1 truncate text-base font-semibold tabular-nums sm:text-lg", tone === "good" && "text-success", tone === "warn" && "text-warning")}>{value}</p>
        </div>
    );
}

function OrderCard({ order: o, today, expanded, onToggle, onLog, onEdit }: { order: SchoolOrderDTO; today: string; expanded: boolean; onToggle: () => void; onLog: (k: OrderEntryKind) => void; onEdit: () => void }) {
    const [cancelling, setCancelling] = useState(false);
    const [reason, setReason] = useState("");
    const [busy, setBusy] = useState(false);
    const status = PAY_STATUS[o.status];
    const open = o.status !== "cancelled";
    const overdue = isOverdue(o, today);
    const chase = open && o.balance > 0 && followUpDue(o, today);
    const pct = o.amount > 0 ? Math.min(100, (o.paid / o.amount) * 100) : 0;
    const noMoneyYet = o.paid === 0 && !o.entries.some((e) => e.kind !== "followup" && !e.void);

    const cancel = async () => {
        if (!reason.trim()) return toast.error("Give a reason for cancelling.");
        setBusy(true);
        try {
            await crmActions.cancelOrder(o.id, reason.trim());
            toast.success("Order cancelled — it stays in the history.");
            setCancelling(false);
        } catch (err) {
            toast.error(getErrorMessage(err, "Couldn't cancel the order."));
        } finally {
            setBusy(false);
        }
    };

    return (
        <li className={cn("overflow-hidden rounded-2xl border bg-card shadow-xs", !open && "bg-muted/30")}>
            {/* The one-line summary: tap to open or close the details. */}
            <button type="button" onClick={onToggle} aria-expanded={expanded} className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
                <div className="min-w-0 flex-1">
                    <p className={cn("truncate text-sm font-semibold", !open && "text-muted-foreground line-through")}>{o.title}</p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        Ordered {niceDate(o.orderDate)}
                        {o.quantity !== null && ` · ${o.quantity.toLocaleString("en-IN")} pcs`}
                        {o.entries.filter((e) => !e.void).length > 0 && ` · ${o.entries.filter((e) => !e.void).length} entries`}
                    </p>
                </div>
                {(overdue || chase) && <span className="size-2 shrink-0 rounded-full bg-destructive" title={chase ? "Payment follow-up due" : "Past the expected date"} />}
                <div className="hidden w-32 shrink-0 sm:block" aria-hidden>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-success" style={{ width: `${pct}%` }} />
                    </div>
                    <p className="mt-1 text-right text-[11px] text-muted-foreground tabular-nums">{Math.round(pct)}% received</p>
                </div>
                <div className="shrink-0 text-right">
                    <p className={cn("text-sm font-bold tabular-nums", open && o.balance > 0 ? "text-warning" : "text-muted-foreground")}>{open ? money(o.balance) : "—"}</p>
                    <span className={cn("mt-0.5 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold", status.chip)}>{status.label}</span>
                </div>
                <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform duration-200", expanded && "rotate-180")} />
            </button>

            {expanded && (
        <div className="space-y-3 border-t px-4 pt-3 pb-4">
            <p className="text-xs text-muted-foreground">
                {o.dueDate && <span className={cn(overdue && "font-semibold text-destructive")}>Full payment expected by {niceDate(o.dueDate)}{overdue ? " (overdue)" : ""}</span>}
            </p>

            <div>
                <div className="flex flex-wrap justify-between gap-x-4 text-xs">
                    <span className="text-muted-foreground">Order <b className="text-foreground tabular-nums">{money(o.amount)}</b></span>
                    <span className="text-muted-foreground">Received <b className="text-success tabular-nums">{money(o.paid)}</b></span>
                    <span className="text-muted-foreground">Pending <b className={cn("tabular-nums", o.balance > 0 ? "text-warning" : "text-foreground")}>{money(o.balance)}</b></span>
                </div>
            </div>

            {open && o.balance > 0 && o.nextFollowUp && (
                <p className={cn("flex items-center gap-1.5 text-sm font-medium", chase ? "text-destructive" : "text-muted-foreground")}>
                    <CalendarClock className="size-4" />
                    {chase ? "Payment follow-up due since " : "Follow up on "}
                    {niceDate(o.nextFollowUp)}
                </p>
            )}
            {open && o.balance > 0 && !o.nextFollowUp && (
                <p className="text-xs text-muted-foreground">No follow-up date set — record a follow-up so this isn't forgotten.</p>
            )}
            {o.notes && <p className="rounded-xl bg-muted/50 px-3 py-2 text-xs whitespace-pre-wrap text-muted-foreground">{o.notes}</p>}
            {o.cancelled && (
                <p className="rounded-xl bg-destructive/10 px-3 py-2 text-xs text-destructive">
                    Cancelled by {o.cancelled.by?.name ?? "someone"} · {niceDate(o.cancelled.at.slice(0, 10))} — {o.cancelled.reason}
                </p>
            )}

            {open && (
                <div className="flex flex-wrap gap-2">
                    {o.balance > 0 && (
                        <Button size="sm" className="gap-1.5" onClick={() => onLog(noMoneyYet ? "advance" : "payment")}>
                            <ArrowDownLeft className="size-3.5" /> {noMoneyYet ? "Record advance" : "Record payment"}
                        </Button>
                    )}
                    {o.balance > 0 && (
                        <Button size="sm" variant="outline" className="gap-1.5" onClick={() => onLog("followup")}>
                            <MessageSquareText className="size-3.5" /> Follow-up
                        </Button>
                    )}
                    <Button size="sm" variant="ghost" className="gap-1.5" onClick={onEdit}>
                        <Pencil className="size-3.5" /> Edit
                    </Button>
                    <Button size="sm" variant="ghost" className="gap-1.5 text-destructive hover:text-destructive" onClick={() => setCancelling((c) => !c)}>
                        Cancel order
                    </Button>
                </div>
            )}
            {cancelling && (
                <div className="space-y-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3">
                    {o.paid > 0 ? (
                        <p className="text-xs text-destructive">
                            {money(o.paid)} has been received against this order. Void those payments first (with a reason), or keep the order.
                        </p>
                    ) : (
                        <>
                            <p className="text-xs text-muted-foreground">Why is this order being cancelled? It stays in the history, struck out.</p>
                            <div className="flex gap-2">
                                <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. School changed vendor" className="h-9" />
                                <Button size="sm" variant="destructive" disabled={busy} onClick={() => void cancel()}>
                                    Cancel order
                                </Button>
                            </div>
                        </>
                    )}
                </div>
            )}

            {o.entries.length > 0 && (
                <div>
                    <p className="mb-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Payment history</p>
                    <ol className="divide-y overflow-hidden rounded-xl border">
                        {ledgerRows(o).map(({ entry, balanceAfter }) => (
                            <EntryRow key={entry.id} entry={entry} balanceAfter={balanceAfter} />
                        ))}
                    </ol>
                </div>
            )}
        </div>
            )}
        </li>
    );
}

function EntryRow({ entry: e, balanceAfter }: { entry: OrderEntryDTO; balanceAfter: number }) {
    const [voiding, setVoiding] = useState(false);
    const [reason, setReason] = useState("");
    const [busy, setBusy] = useState(false);
    const money_ = e.kind !== "followup";
    const isVoid = Boolean(e.void);

    const confirmVoid = async () => {
        if (!reason.trim()) return toast.error("Give a reason for voiding this entry.");
        setBusy(true);
        try {
            await crmActions.voidOrderEntry(e.id, reason.trim());
            toast.success("Entry voided — it stays in the history.");
            setVoiding(false);
        } catch (err) {
            toast.error(getErrorMessage(err, "Couldn't void the entry."));
        } finally {
            setBusy(false);
        }
    };

    return (
        <li className={cn("space-y-1.5 px-3 py-2.5 text-sm", isVoid && "bg-muted/40")}>
            <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                    <p className={cn("font-medium", isVoid && "text-muted-foreground line-through")}>
                        {ENTRY_LABEL[e.kind]}
                        <span className="font-normal text-muted-foreground"> · {niceDate(e.date)}</span>
                        {e.method && <span className="font-normal text-muted-foreground"> · {METHOD_LABEL[e.method] ?? e.method}</span>}
                        {e.reference && <span className="font-normal text-muted-foreground"> · {e.reference}</span>}
                    </p>
                    {e.note && <p className="mt-0.5 text-xs whitespace-pre-wrap text-muted-foreground">{e.note}</p>}
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                        logged by <ActorChip actor={e.by} at={e.createdAt} /> · {ago(e.createdAt)}
                        {e.nextFollowUp && <span>· follow up {niceDate(e.nextFollowUp)}</span>}
                    </p>
                    {isVoid && e.void && (
                        <p className="mt-1 text-xs font-medium text-destructive">
                            Voided by {e.void.by?.name ?? "someone"}: {e.void.reason}
                        </p>
                    )}
                </div>
                {money_ && (
                    <div className="shrink-0 text-right">
                        <p className={cn("font-semibold tabular-nums", isVoid ? "text-muted-foreground line-through" : "text-success")}>+ {money(e.amount)}</p>
                        {!isVoid && <p className="text-[11px] text-muted-foreground tabular-nums">pending {money(balanceAfter)}</p>}
                    </div>
                )}
                {!isVoid && (
                    <Button type="button" size="icon" variant="ghost" className="size-7 shrink-0" aria-label="Void this entry" title="Void (keeps it in the history)" onClick={() => setVoiding((v) => !v)}>
                        <Undo2 className="size-3.5" />
                    </Button>
                )}
            </div>
            {voiding && (
                <div className="flex gap-2">
                    <Input value={reason} onChange={(e2) => setReason(e2.target.value)} placeholder="Why is this being voided? e.g. cheque bounced" className="h-9" autoFocus />
                    <Button size="sm" variant="destructive" disabled={busy} onClick={() => void confirmVoid()}>
                        Void
                    </Button>
                </div>
            )}
        </li>
    );
}
