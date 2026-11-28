// src/pages/crm/EntryDialog.tsx — log money received against an order (advance or a later payment), or a follow-up call.
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import type { OrderEntryKind, PaymentMethod, SchoolOrderDTO } from "@robago/shared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { money, niceDate, todayIso } from "@/lib/accounts/format";
import { getErrorMessage, getFieldErrors } from "@/lib/errors";
import { crmActions } from "@/lib/crm/store";
import { METHOD_LABEL } from "@/lib/crm/payments";
import { parseAmount } from "@/lib/staff/calc";
import { cn } from "@/lib/utils";
import { Field } from "./VisitFields";

interface Props {
    order: SchoolOrderDTO | null;
    schoolName: string;
    initialKind: OrderEntryKind;
    onClose: () => void;
}

export default function EntryDialog({ order, ...rest }: Props) {
    return (
        <Dialog open={Boolean(order)} onOpenChange={(o) => !o && rest.onClose()}>
            {order && <Form key={`${order.id}-${rest.initialKind}`} order={order} {...rest} />}
        </Dialog>
    );
}

const KINDS: { id: OrderEntryKind; label: string; hint: string }[] = [
    { id: "advance", label: "Advance", hint: "Booking money" },
    { id: "payment", label: "Payment", hint: "A later instalment" },
    { id: "followup", label: "Follow-up", hint: "Called / visited, no money" },
];
const selectCls =
    "border-input h-9 w-full rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

function Form({ order, schoolName, initialKind, onClose }: Omit<Props, "order"> & { order: SchoolOrderDTO }) {
    const [kind, setKind] = useState<OrderEntryKind>(initialKind);
    const [date, setDate] = useState(todayIso());
    const [amount, setAmount] = useState("");
    const [method, setMethod] = useState<PaymentMethod | "">("");
    const [reference, setReference] = useState("");
    const [note, setNote] = useState("");
    const [nextFollowUp, setNextFollowUp] = useState("");
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [message, setMessage] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    const isMoney = kind !== "followup";
    const parsed = amount.trim() ? parseAmount(amount) : null;
    const pendingAfter = isMoney && parsed ? Math.round((order.balance - parsed) * 100) / 100 : order.balance;

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const next: Record<string, string> = {};
        if (isMoney) {
            if (!parsed || parsed <= 0) next.amount = "Enter the amount received";
            else if (parsed > order.balance + 0.004) next.amount = `Only ${money(order.balance)} is pending on this order`;
        } else if (!note.trim()) next.note = "Write what was said";
        if (Object.keys(next).length) return setErrors(next);

        setSaving(true);
        setErrors({});
        setMessage(null);
        try {
            await crmActions.addOrderEntry(order.id, {
                kind,
                amount: isMoney ? (parsed as number) : 0,
                date,
                method: isMoney ? method : "",
                reference: isMoney ? reference.trim() : "",
                note: note.trim(),
                nextFollowUp,
            });
            toast.success(
                isMoney
                    ? `${money(parsed as number)} recorded${pendingAfter > 0 ? ` · ${money(pendingAfter)} still pending` : " · fully paid 🎉"}`
                    : "Follow-up saved",
            );
            onClose();
        } catch (err) {
            setErrors(getFieldErrors(err) ?? {});
            setMessage(getErrorMessage(err, "Couldn't save. Please try again."));
        } finally {
            setSaving(false);
        }
    };

    return (
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
            <DialogHeader>
                <DialogTitle>Log against “{order.title}”</DialogTitle>
                <DialogDescription>
                    {schoolName} · order {money(order.amount)} · received {money(order.paid)} ·{" "}
                    <b className="text-foreground">{money(order.balance)} pending</b>
                    {order.dueDate ? ` · expected by ${niceDate(order.dueDate)}` : ""}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={submit} className="space-y-4">
                <div role="radiogroup" aria-label="What are you logging" className="grid grid-cols-3 gap-2">
                    {KINDS.map((k) => (
                        <button
                            key={k.id}
                            type="button"
                            role="radio"
                            aria-checked={kind === k.id}
                            onClick={() => {
                                setKind(k.id);
                                setErrors({});
                            }}
                            className={cn(
                                "rounded-xl border px-2.5 py-2 text-left transition-colors",
                                kind === k.id ? "border-primary bg-primary/5 ring-1 ring-primary/30" : "hover:bg-muted/60",
                            )}
                        >
                            <span className="block text-sm leading-tight font-semibold">{k.label}</span>
                            <span className="block truncate text-[11px] text-muted-foreground">{k.hint}</span>
                        </button>
                    ))}
                </div>

                {isMoney && (
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label="Amount received (₹)" error={errors.amount}>
                            <div className="flex gap-2">
                                <Input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" autoFocus placeholder="e.g. 25000" />
                                <Button type="button" variant="outline" className="shrink-0" onClick={() => setAmount(String(order.balance))} title="Fill in the whole pending balance">
                                    Full
                                </Button>
                            </div>
                        </Field>
                        <Field label="Date received" error={errors.date}>
                            <Input type="date" value={date} max={todayIso()} onChange={(e) => setDate(e.target.value)} />
                        </Field>
                        <Field label="How was it paid?">
                            <select className={selectCls} value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod | "")}>
                                <option value="">—</option>
                                {Object.entries(METHOD_LABEL).map(([id, label]) => (
                                    <option key={id} value={id}>
                                        {label}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <Field label="Reference (UTR / cheque no.)">
                            <Input value={reference} onChange={(e) => setReference(e.target.value)} />
                        </Field>
                    </div>
                )}
                {!isMoney && (
                    <Field label="Date" error={errors.date}>
                        <Input type="date" value={date} max={todayIso()} onChange={(e) => setDate(e.target.value)} />
                    </Field>
                )}

                <Field label={isMoney ? "Note (optional)" : "What was said?"} error={errors.note}>
                    <Textarea
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        rows={isMoney ? 2 : 3}
                        autoFocus={!isMoney}
                        placeholder={isMoney ? "e.g. Part payment, balance after the exams" : "Spoke to the accountant — will release after the 10th…"}
                    />
                </Field>

                {isMoney && parsed && parsed > 0 && parsed <= order.balance + 0.004 && (
                    <p className="rounded-xl bg-muted/60 px-3 py-2 text-sm">
                        After this, <b>{pendingAfter > 0 ? `${money(pendingAfter)} will still be pending` : "the order will be fully paid"}</b>.
                    </p>
                )}

                {(!isMoney || pendingAfter > 0) && (
                    <Field
                        label={isMoney ? "Follow up on the rest (recommended)" : "Follow up again on"}
                        error={errors.nextFollowUp}
                        hint={isMoney ? "Set a date so the pending balance isn't forgotten — it shows as “follow-up due”." : undefined}
                    >
                        <Input type="date" value={nextFollowUp} min={date} onChange={(e) => setNextFollowUp(e.target.value)} />
                    </Field>
                )}

                {message && <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">{message}</p>}
                <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button type="submit" disabled={saving}>
                        {saving ? "Saving…" : isMoney ? "Record payment" : "Save follow-up"}
                    </Button>
                </div>
            </form>
        </DialogContent>
    );
}
