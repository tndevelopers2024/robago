// src/lib/accounts/exportTables.ts
// Turns accounts data into plain tables (rows of text and numbers). The PDF and the Excel writers both read
// these, so the two files always show exactly the same figures and the logic lives in one place.
import { format, parseISO } from "date-fns";
import type { AccountDTO, AccountKind, EntryDTO } from "@robago/shared";
import { isOverdue } from "./format";

export type Status = "Overdue" | "Pending" | "Settled";

export const statusOf = (a: AccountDTO): Status =>
    a.balance <= 0 ? "Settled" : isOverdue(a.dueDate, a.balance) ? "Overdue" : "Pending";

const METHOD_LABEL: Record<string, string> = {
    cash: "Cash",
    bank: "Bank transfer",
    upi: "UPI",
    cheque: "Cheque",
    other: "Other",
};

const niceDate = (iso: string) => (iso ? format(parseISO(iso), "d MMM yyyy") : "");

export interface Labels {
    /** "Debtors" / "Creditors". */
    title: string;
    /** "To collect" / "To pay". */
    short: string;
    /** "Received" / "Paid". */
    paidWord: string;
}

export const labelsFor = (kind: AccountKind): Labels =>
    kind === "debtor"
        ? { title: "Debtors", short: "To collect", paidWord: "Received" }
        : { title: "Creditors", short: "To pay", paidWord: "Paid" };

// ---- the list of accounts ------------------------------------------------------------------

export interface PartiesTable {
    title: string;
    /** Lines under the title: which filter is applied, when it was made. */
    subtitle: string[];
    head: string[];
    rows: {
        name: string;
        group: string;
        dueDate: string; // ISO or ""
        billed: number;
        paid: number;
        balance: number;
        status: Status;
        lastPayment: string;
    }[];
    totals: { billed: number; paid: number; balance: number };
}

export function partiesTable(kind: AccountKind, accounts: AccountDTO[], filterNote: string): PartiesTable {
    const l = labelsFor(kind);
    const sum = (pick: (a: AccountDTO) => number) => accounts.reduce((s, a) => s + pick(a), 0);
    return {
        title: `${l.title} — ${l.short.toLowerCase()}`,
        subtitle: [
            `${accounts.length} ${accounts.length === 1 ? "account" : "accounts"}${filterNote ? ` · ${filterNote}` : ""}`,
        ],
        head: ["S.No", "Name", "Group", "Due date", "Total", l.paidWord, "Pending", "Status", "Last payment"],
        rows: accounts.map((a) => ({
            name: a.name,
            group: a.group,
            dueDate: a.dueDate,
            billed: a.billed,
            paid: a.paid,
            balance: a.balance,
            status: statusOf(a),
            lastPayment: a.lastPayment ? `${niceDate(a.lastPayment.date)}` : "",
        })),
        totals: { billed: sum((a) => a.billed), paid: sum((a) => a.paid), balance: sum((a) => a.balance) },
    };
}

// ---- one account's ledger ("statement") ----------------------------------------------------

export interface StatementTable {
    title: string;
    kindLabel: string;
    /** Label/value pairs shown above the ledger. */
    facts: [string, string][];
    head: string[];
    rows: {
        date: string; // ISO
        entry: string;
        amount: number;
        /** +amount raises what is owed, -amount lowers it; 0 for a voided row. */
        method: string;
        reference: string;
        note: string;
        by: string;
        /** Running pending balance after this row (voided rows don't move it). */
        balanceAfter: number;
        voided: boolean;
        type: "charge" | "payment";
    }[];
    totals: { billed: number; paid: number; balance: number };
    voidedCount: number;
}

export function statementTable(account: AccountDTO, entries: EntryDTO[]): StatementTable {
    const creditor = account.kind === "creditor";
    const l = labelsFor(account.kind);

    // Oldest first, so the running balance reads like a bank statement.
    const ordered = [...entries].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));

    let running = 0;
    let billed = 0;
    let paid = 0;
    const rows = ordered.map((e) => {
        const voided = Boolean(e.void);
        if (!voided) {
            if (e.type === "payment") {
                paid += e.amount;
                running -= e.amount;
            } else {
                billed += e.amount;
                running += e.amount;
            }
        }
        const label =
            e.type === "payment"
                ? creditor
                    ? "Payment made"
                    : "Payment received"
                : creditor
                  ? "New bill"
                  : "New amount owed";
        return {
            date: e.date,
            entry: voided ? `${label} (voided)` : label,
            amount: e.amount,
            method: e.method ? (METHOD_LABEL[e.method] ?? e.method) : "",
            reference: e.reference,
            note: voided && e.void ? [e.note, `Voided: ${e.void.reason}`].filter(Boolean).join(" — ") : e.note,
            by: e.createdBy.name,
            balanceAfter: Math.round(running * 100) / 100,
            voided,
            type: e.type,
        };
    });

    return {
        title: `Statement — ${account.name}`,
        kindLabel: `${l.title.slice(0, -1)} (${l.short.toLowerCase()})`,
        facts: [
            ["Account", account.name],
            ["Type", `${l.title.slice(0, -1)} · ${l.short.toLowerCase()}`],
            ...(account.group ? ([["Group", account.group]] as [string, string][]) : []),
            ...(account.phone ? ([["Phone", account.phone]] as [string, string][]) : []),
            ...(account.dueDate ? ([["Due date", niceDate(account.dueDate)]] as [string, string][]) : []),
        ],
        head: ["Date", "Entry", "Amount", "Method", "Reference", "Note", "Recorded by", "Pending after"],
        rows,
        totals: { billed, paid, balance: Math.round((billed - paid) * 100) / 100 },
        voidedCount: rows.filter((r) => r.voided).length,
    };
}
