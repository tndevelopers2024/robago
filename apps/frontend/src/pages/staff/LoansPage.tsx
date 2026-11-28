// src/pages/staff/LoansPage.tsx — every employee's loan at a glance: given, recovered so far, still pending.
import { useMemo, useState } from "react";
import { StickyNote } from "lucide-react";
import SheetGrid, { type SheetColumn } from "@/components/sheet/SheetGrid";
import { formatINR } from "@/lib/staff/calc";
import type { EmployeeLoan } from "@/lib/staff/calc";
import type { Employee } from "@/lib/staff/types";
import { cn } from "@/lib/utils";
import LoanLedgerDialog from "./LoanLedgerDialog";
import { useStaffContext } from "./staffContext";
import { EmployeeAvatar } from "./staffUi";

interface LoanRow {
    emp: Employee;
    loan: EmployeeLoan;
    /** Newest note, whether it was written on a loan or on a monthly deduction. */
    latestNote: string;
}

function latestNoteOf(loan: EmployeeLoan): string {
    const notes = [
        ...loan.loans.filter((l) => l.note).map((l) => ({ at: l.date, note: l.note })),
        ...loan.deductions.filter((d) => d.note).map((d) => ({ at: `${d.month}-99`, note: d.note })),
    ].sort((a, b) => (a.at < b.at ? 1 : -1));
    return notes[0]?.note ?? "";
}

const money = (n: number) => (n ? formatINR(n) : "");

const columns: SheetColumn<LoanRow>[] = [
    {
        id: "name",
        label: "Name",
        header: "Name",
        width: 210,
        sticky: true,
        getValue: (r) => r.emp.name,
        render: (r) => (
            <span className="flex items-center gap-2">
                <EmployeeAvatar name={r.emp.name} emp={r.emp} className={cn("size-6 text-[9px]", !r.emp.active && "opacity-50")} />
                <span className={cn("truncate font-semibold", !r.emp.active && "text-muted-foreground line-through")}>
                    {r.emp.name}
                </span>
            </span>
        ),
        footer: (rows) => <span className="text-muted-foreground">Total · {rows.length} staff</span>,
    },
    {
        id: "given",
        label: "Loan given",
        header: "Loan given",
        subHeader: "total",
        width: 130,
        align: "right",
        getValue: (r) => r.loan.given,
        render: (r) => <span className="font-medium">{money(r.loan.given)}</span>,
        footer: (rows) => formatINR(rows.reduce((s, r) => s + r.loan.given, 0)),
    },
    {
        id: "deducted",
        label: "Deducted so far",
        header: "Deducted so far",
        subHeader: "from salaries",
        width: 138,
        align: "right",
        getValue: (r) => r.loan.deducted,
        render: (r) => <span className="font-medium text-success">{money(r.loan.deducted)}</span>,
        footer: (rows) => formatINR(rows.reduce((s, r) => s + r.loan.deducted, 0)),
    },
    {
        id: "pending",
        label: "Pending amount",
        header: "Pending amount",
        subHeader: "given − deducted",
        width: 150,
        align: "right",
        getValue: (r) => r.loan.pending,
        render: (r) => (
            <span className={cn("font-bold", r.loan.pending > 0 ? "text-warning" : "text-muted-foreground")}>
                {r.loan.given ? formatINR(r.loan.pending) : ""}
            </span>
        ),
        cellClassName: (r) => (r.loan.pending > 0 ? "bg-warning-soft/40" : undefined),
        footer: (rows) => formatINR(rows.reduce((s, r) => s + r.loan.pending, 0)),
    },
    {
        id: "note",
        label: "Note",
        header: "Note",
        subHeader: "click a row for details",
        width: 280,
        grow: true,
        getValue: (r) => r.latestNote,
        getNumber: () => null,
        render: (r) =>
            r.latestNote ? (
                <span className="flex items-center gap-1.5 text-muted-foreground" title={r.latestNote}>
                    <StickyNote className="size-3.5 shrink-0 text-primary" />
                    <span className="truncate">{r.latestNote}</span>
                </span>
            ) : null,
    },
];

export default function LoansPage() {
    const { employees, loanBook } = useStaffContext();
    const [openId, setOpenId] = useState<string | null>(null);

    const rows = useMemo<LoanRow[]>(
        () =>
            employees.map((emp) => {
                const loan = loanBook.of(emp.id);
                return { emp, loan, latestNote: latestNoteOf(loan) };
            }),
        [employees, loanBook],
    );
    const totals = useMemo(
        () => ({
            given: rows.reduce((s, r) => s + r.loan.given, 0),
            deducted: rows.reduce((s, r) => s + r.loan.deducted, 0),
            pending: rows.reduce((s, r) => s + r.loan.pending, 0),
            people: rows.filter((r) => r.loan.pending > 0).length,
        }),
        [rows],
    );
    const open = employees.find((e) => e.id === openId) ?? null;

    return (
        <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Summary label="Total loan given" value={formatINR(totals.given)} />
                <Summary label="Deducted so far" value={formatINR(totals.deducted)} tone="good" />
                <Summary
                    label="Pending amount"
                    value={formatINR(totals.pending)}
                    tone="warn"
                    sub={`${totals.people} ${totals.people === 1 ? "person has" : "people have"} a pending loan`}
                />
            </div>
            <SheetGrid
                rows={rows}
                columns={columns}
                getRowId={(r) => r.emp.id}
                onCellClick={(row) => setOpenId(row.emp.id)}
                formatStat={formatINR}
                emptyMessage="No staff match your search."
                storageKey="loans-sheet"
            />
            <p className="text-xs text-muted-foreground">
                Click any row to give a loan or read its notes. The monthly recovery is entered on the Salary sheet.
            </p>
            <LoanLedgerDialog
                employee={open ? { id: open.id, name: open.name } : null}
                onOpenChange={(o) => !o && setOpenId(null)}
            />
        </div>
    );
}

function Summary({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "warn" | "good" }) {
    return (
        <div className="rounded-2xl border bg-card p-4 shadow-xs">
            <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{label}</p>
            <p
                className={cn(
                    "font-heading mt-1 truncate text-2xl font-semibold tabular-nums",
                    tone === "warn" && "text-warning",
                    tone === "good" && "text-success",
                )}
            >
                {value}
            </p>
            {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
        </div>
    );
}
