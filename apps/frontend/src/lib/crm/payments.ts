// src/lib/crm/payments.ts — school orders and payments: labels, colours and the small calculations the screens share.
import type { OrderEntryDTO, OrderEntryKind, OrderPayStatus, SchoolOrderDTO } from "@robago/shared";
import { isMoneyEntry } from "@robago/shared";

export const ENTRY_LABEL: Record<OrderEntryKind, string> = {
    advance: "Advance received",
    payment: "Payment received",
    followup: "Follow-up",
};

export const METHOD_LABEL: Record<string, string> = {
    cash: "Cash",
    bank: "Bank transfer",
    upi: "UPI",
    cheque: "Cheque",
    other: "Other",
};

export const PAY_STATUS: Record<OrderPayStatus, { label: string; chip: string; hex: string }> = {
    unpaid: { label: "Nothing received", chip: "bg-destructive/10 text-destructive", hex: "#ef4444" },
    partial: { label: "Part paid", chip: "bg-amber-500/10 text-amber-700", hex: "#f59e0b" },
    paid: { label: "Fully paid", chip: "bg-success/10 text-success", hex: "#16a34a" },
    cancelled: { label: "Cancelled", chip: "bg-muted text-muted-foreground", hex: "#94a3b8" },
};

/** Past its expected-payment date with money still pending. */
export const isOverdue = (o: Pick<SchoolOrderDTO, "dueDate" | "balance" | "status">, today: string) =>
    o.status !== "cancelled" && o.balance > 0 && Boolean(o.dueDate) && o.dueDate < today;

/** A payment chase is due today or earlier. */
export const followUpDue = (o: Pick<SchoolOrderDTO, "nextFollowUp">, today: string) =>
    Boolean(o.nextFollowUp) && o.nextFollowUp <= today;

export interface LedgerRow {
    entry: OrderEntryDTO;
    /** What is still pending on the order after this entry (voided entries and notes don't move it). */
    balanceAfter: number;
}

/** The order's ledger, oldest first, each row with the pending balance after it — reads like a bank statement. */
export function ledgerRows(order: Pick<SchoolOrderDTO, "amount" | "entries">): LedgerRow[] {
    let pending = order.amount;
    return order.entries.map((entry) => {
        if (!entry.void && isMoneyEntry(entry.kind)) pending = Math.round((pending - entry.amount) * 100) / 100;
        return { entry, balanceAfter: pending };
    });
}

/** Ordered / received / pending across orders (cancelled orders are not counted). */
export function orderTotals(orders: Pick<SchoolOrderDTO, "amount" | "paid" | "balance" | "status">[]) {
    const live = orders.filter((o) => o.status !== "cancelled");
    const round = (n: number) => Math.round(n * 100) / 100;
    return {
        ordered: round(live.reduce((s, o) => s + o.amount, 0)),
        received: round(live.reduce((s, o) => s + o.paid, 0)),
        pending: round(live.reduce((s, o) => s + o.balance, 0)),
        count: live.length,
    };
}
