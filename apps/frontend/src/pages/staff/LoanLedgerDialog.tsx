// src/pages/staff/LoanLedgerDialog.tsx — one employee's loan history: add a loan, see every loan and every
// monthly deduction with its note, edit or delete a loan.
import { useMemo, useState, type FormEvent } from "react";
import { format, parseISO } from "date-fns";
import { Pencil, StickyNote, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { buildLoanBook, formatINR, isoDate, parseAmount } from "@/lib/staff/calc";
import { staffActions, useLoans } from "@/lib/staff/staffStore";
import { getErrorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";

interface Props {
    employee: { id: string; name: string } | null;
    onOpenChange: (open: boolean) => void;
}

export default function LoanLedgerDialog({ employee, onOpenChange }: Props) {
    return (
        <Dialog open={Boolean(employee)} onOpenChange={onOpenChange}>
            {employee && <Body key={employee.id} employee={employee} />}
        </Dialog>
    );
}

function Body({ employee }: { employee: { id: string; name: string } }) {
    const { data } = useLoans();
    const book = useMemo(() => buildLoanBook(data), [data]);
    const mine = book.of(employee.id);

    const [editingId, setEditingId] = useState<string | null>(null);
    const [date, setDate] = useState(() => isoDate(new Date()));
    const [amountText, setAmountText] = useState("");
    const [note, setNote] = useState("");
    const [saving, setSaving] = useState(false);
    const [confirmId, setConfirmId] = useState<string | null>(null);

    const reset = () => {
        setEditingId(null);
        setDate(isoDate(new Date()));
        setAmountText("");
        setNote("");
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const amount = parseAmount(amountText);
        if (!amount || amount <= 0) return toast.error("Enter the loan amount.");
        if (!date) return toast.error("Pick the date the loan was given.");
        setSaving(true);
        try {
            if (editingId) await staffActions.updateLoan(editingId, { date, amount, note: note.trim() });
            else await staffActions.addLoan({ employeeId: employee.id, date, amount, note: note.trim() });
            toast.success(editingId ? "Loan updated" : `Loan of ${formatINR(amount)} added`);
            reset();
        } catch (err) {
            toast.error(getErrorMessage(err, "Couldn't save the loan."));
        } finally {
            setSaving(false);
        }
    };

    const remove = async (id: string) => {
        try {
            await staffActions.deleteLoan(id);
            if (editingId === id) reset();
        } catch (err) {
            toast.error(getErrorMessage(err, "Couldn't delete the loan."));
        } finally {
            setConfirmId(null);
        }
    };

    // One timeline, newest first: loans given and amounts recovered from salary.
    const history = [
        ...mine.loans.map((l) => ({ kind: "loan" as const, sort: l.date, ...l })),
        ...mine.deductions.map((d) => ({ kind: "deduction" as const, sort: `${d.month}-99`, ...d })),
    ].sort((a, b) => (a.sort < b.sort ? 1 : -1));

    return (
        <DialogContent className="max-h-[92dvh] gap-0 overflow-y-auto p-0 sm:max-w-xl">
            <DialogHeader className="border-b px-5 py-4 text-left">
                <DialogTitle>{employee.name} · Loan</DialogTitle>
                <DialogDescription>
                    Add the money lent. How much to recover each month is set on the Salary sheet.
                </DialogDescription>
            </DialogHeader>

            <div className="space-y-5 px-5 py-5">
                <div className="grid grid-cols-3 gap-2">
                    <Stat label="Loan given" value={formatINR(mine.given)} />
                    <Stat label="Deducted so far" value={formatINR(mine.deducted)} />
                    <Stat label="Pending" value={formatINR(mine.pending)} tone={mine.pending > 0 ? "warn" : "good"} />
                </div>

                <form onSubmit={submit} className="space-y-3 rounded-xl border p-3.5">
                    <p className="text-xs font-semibold tracking-[0.12em] text-primary uppercase">
                        {editingId ? "Edit loan" : "Give a loan"}
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <label className="flex flex-col gap-1.5">
                            <span className="text-xs font-medium text-muted-foreground">Amount (₹)</span>
                            <Input
                                value={amountText}
                                onChange={(e) => setAmountText(e.target.value)}
                                inputMode="decimal"
                                placeholder="e.g. 30000"
                            />
                        </label>
                        <label className="flex flex-col gap-1.5">
                            <span className="text-xs font-medium text-muted-foreground">Date given</span>
                            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                        </label>
                        <label className="flex flex-col gap-1.5 sm:col-span-2">
                            <span className="text-xs font-medium text-muted-foreground">Note (optional)</span>
                            <Input
                                value={note}
                                maxLength={500}
                                onChange={(e) => setNote(e.target.value)}
                                placeholder="e.g. Medical emergency"
                            />
                        </label>
                    </div>
                    <div className="flex justify-end gap-2">
                        {editingId && (
                            <Button type="button" variant="outline" size="sm" onClick={reset}>
                                Cancel
                            </Button>
                        )}
                        <Button type="submit" size="sm" disabled={saving}>
                            {saving ? "Saving…" : editingId ? "Save changes" : "Add loan"}
                        </Button>
                    </div>
                </form>

                <div>
                    <p className="mb-2 text-xs font-semibold tracking-[0.12em] text-primary uppercase">History</p>
                    {history.length === 0 ? (
                        <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">
                            No loan yet.
                        </p>
                    ) : (
                        <ul className="divide-y rounded-xl border text-sm">
                            {history.map((h) =>
                                h.kind === "loan" ? (
                                    <li key={h.id} className="flex items-start gap-3 px-3 py-2.5">
                                        <div className="min-w-0 flex-1">
                                            <p className="font-medium">
                                                Loan given{" "}
                                                <span className="text-muted-foreground">
                                                    · {format(parseISO(h.date), "d MMM yyyy")}
                                                </span>
                                            </p>
                                            {h.note && <Note text={h.note} />}
                                        </div>
                                        <span className="font-semibold tabular-nums">+ {formatINR(h.amount)}</span>
                                        <div className="flex shrink-0 gap-0.5">
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                className="size-7"
                                                aria-label="Edit loan"
                                                onClick={() => {
                                                    setEditingId(h.id);
                                                    setDate(h.date);
                                                    setAmountText(String(h.amount));
                                                    setNote(h.note);
                                                }}
                                            >
                                                <Pencil className="size-3.5" />
                                            </Button>
                                            {confirmId === h.id ? (
                                                <Button
                                                    type="button"
                                                    variant="destructive"
                                                    size="sm"
                                                    className="h-7 px-2 text-xs"
                                                    onClick={() => void remove(h.id)}
                                                >
                                                    Delete?
                                                </Button>
                                            ) : (
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    className="size-7 text-destructive hover:text-destructive"
                                                    aria-label="Delete loan"
                                                    onClick={() => setConfirmId(h.id)}
                                                >
                                                    <Trash2 className="size-3.5" />
                                                </Button>
                                            )}
                                        </div>
                                    </li>
                                ) : (
                                    <li key={h.month} className="flex items-start gap-3 bg-muted/30 px-3 py-2.5">
                                        <div className="min-w-0 flex-1">
                                            <p className="font-medium">
                                                Deducted from salary{" "}
                                                <span className="text-muted-foreground">
                                                    · {format(parseISO(`${h.month}-01`), "MMM yyyy")}
                                                </span>
                                            </p>
                                            {h.note && <Note text={h.note} />}
                                        </div>
                                        <span className="font-semibold text-success tabular-nums">
                                            − {formatINR(h.amount)}
                                        </span>
                                    </li>
                                ),
                            )}
                        </ul>
                    )}
                </div>
            </div>
        </DialogContent>
    );
}

function Note({ text }: { text: string }) {
    return (
        <p className="mt-0.5 flex items-start gap-1.5 text-xs text-muted-foreground">
            <StickyNote className="mt-0.5 size-3 shrink-0" />
            <span className="break-words">{text}</span>
        </p>
    );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "warn" | "good" }) {
    return (
        <div className="min-w-0 rounded-xl bg-muted/50 p-3">
            <p className="truncate text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">{label}</p>
            <p
                className={cn(
                    "font-heading mt-1 truncate text-base font-semibold tabular-nums sm:text-lg",
                    tone === "warn" && "text-warning",
                    tone === "good" && "text-success",
                )}
            >
                {value}
            </p>
        </div>
    );
}
