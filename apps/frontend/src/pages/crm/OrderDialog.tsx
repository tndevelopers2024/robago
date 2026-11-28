// src/pages/crm/OrderDialog.tsx — a school confirmed an order: log what was ordered and its value, plus any advance
// received right then. (Also used to correct an order's details afterwards.)
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import type { CreateOrderInput, PaymentMethod, SchoolOrderDTO } from "@robago/shared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { todayIso, money } from "@/lib/accounts/format";
import { getErrorMessage, getFieldErrors } from "@/lib/errors";
import { crmActions } from "@/lib/crm/store";
import { METHOD_LABEL } from "@/lib/crm/payments";
import { parseAmount } from "@/lib/staff/calc";
import { Field } from "./VisitFields";

interface Props {
    open: boolean;
    schoolId: string;
    schoolName: string;
    /** Set to correct an existing order; leave out to log a new one. */
    order?: SchoolOrderDTO | null;
    onOpenChange: (o: boolean) => void;
}

export default function OrderDialog({ open, ...rest }: Props) {
    return (
        <Dialog open={open} onOpenChange={rest.onOpenChange}>
            {open && <Form key={rest.order?.id ?? "new"} {...rest} />}
        </Dialog>
    );
}

const selectCls =
    "border-input h-9 w-full rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

function Form({ schoolId, schoolName, order, onOpenChange }: Omit<Props, "open">) {
    const editing = Boolean(order);
    const [title, setTitle] = useState(order?.title ?? "");
    const [orderDate, setOrderDate] = useState(order?.orderDate ?? todayIso());
    const [quantity, setQuantity] = useState(order?.quantity != null ? String(order.quantity) : "");
    const [amount, setAmount] = useState(order ? String(order.amount) : "");
    const [dueDate, setDueDate] = useState(order?.dueDate ?? "");
    const [notes, setNotes] = useState(order?.notes ?? "");
    // Only when creating: money received when the order was confirmed.
    const [advance, setAdvance] = useState("");
    const [advDate, setAdvDate] = useState(todayIso());
    const [advMethod, setAdvMethod] = useState<PaymentMethod | "">("");
    const [advRef, setAdvRef] = useState("");
    const [nextFollowUp, setNextFollowUp] = useState("");
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [message, setMessage] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const next: Record<string, string> = {};
        const total = parseAmount(amount);
        const adv = advance.trim() ? parseAmount(advance) : null;
        if (!title.trim()) next.title = "Say what was ordered";
        if (!total || total <= 0) next.amount = "Enter the order value";
        if (quantity.trim() && !/^\d+$/.test(quantity.trim())) next.quantity = "Use a whole number";
        if (advance.trim() && (adv === undefined || adv === null || adv <= 0)) next.advance = "Enter the advance amount";
        if (adv && total && adv > total) next.advance = "The advance can't be more than the order value";
        if (Object.keys(next).length) return setErrors(next);

        const base = {
            orderDate,
            title: title.trim(),
            quantity: quantity.trim() ? Number(quantity.trim()) : null,
            amount: total as number,
            dueDate,
            notes: notes.trim(),
        };
        setSaving(true);
        setErrors({});
        setMessage(null);
        try {
            if (order) await crmActions.updateOrder(order.id, base);
            else {
                const input: CreateOrderInput = {
                    ...base,
                    ...(adv
                        ? { advance: { amount: adv, date: advDate, method: advMethod, reference: advRef.trim(), note: "Advance" } }
                        : {}),
                    nextFollowUp,
                };
                await crmActions.createOrder(schoolId, input);
            }
            toast.success(order ? "Order updated" : adv ? `Order saved · advance ${money(adv)} recorded` : "Order saved");
            onOpenChange(false);
        } catch (err) {
            setErrors(getFieldErrors(err) ?? {});
            setMessage(getErrorMessage(err, "Couldn't save the order. Please try again."));
        } finally {
            setSaving(false);
        }
    };

    return (
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
            <DialogHeader>
                <DialogTitle>{editing ? "Edit order" : "New order"} · {schoolName}</DialogTitle>
                <DialogDescription>
                    {editing
                        ? "Correct the order's details. Payments are recorded separately and can't be changed here."
                        : "Log the order, then every payment against it — the advance, follow-up payments, everything."}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={submit} className="space-y-4">
                <Field label="What was ordered?" error={errors.title}>
                    <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. School bags — 500 pcs" autoFocus />
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Order value (₹)" error={errors.amount} hint="The total the school has to pay.">
                        <Input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="e.g. 150000" />
                    </Field>
                    <Field label="Quantity (optional)" error={errors.quantity}>
                        <Input value={quantity} onChange={(e) => setQuantity(e.target.value)} inputMode="numeric" placeholder="e.g. 500" />
                    </Field>
                    <Field label="Order date" error={errors.orderDate}>
                        <Input type="date" value={orderDate} max={todayIso()} onChange={(e) => setOrderDate(e.target.value)} />
                    </Field>
                    <Field label="Full payment expected by (optional)" error={errors.dueDate}>
                        <Input type="date" value={dueDate} min={orderDate} onChange={(e) => setDueDate(e.target.value)} />
                    </Field>
                </div>

                {!editing && (
                    <fieldset className="space-y-3 rounded-2xl border p-3.5">
                        <legend className="px-1 text-xs font-semibold tracking-wide text-primary uppercase">Advance received (optional)</legend>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field label="Advance amount (₹)" error={errors.advance}>
                                <Input value={advance} onChange={(e) => setAdvance(e.target.value)} inputMode="decimal" placeholder="Leave empty if none yet" />
                            </Field>
                            <Field label="Date received">
                                <Input type="date" value={advDate} max={todayIso()} onChange={(e) => setAdvDate(e.target.value)} disabled={!advance.trim()} />
                            </Field>
                            <Field label="How was it paid?">
                                <select className={selectCls} value={advMethod} onChange={(e) => setAdvMethod(e.target.value as PaymentMethod | "")} disabled={!advance.trim()}>
                                    <option value="">—</option>
                                    {Object.entries(METHOD_LABEL).map(([id, label]) => (
                                        <option key={id} value={id}>
                                            {label}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                            <Field label="Reference (UTR / cheque no.)">
                                <Input value={advRef} onChange={(e) => setAdvRef(e.target.value)} disabled={!advance.trim()} />
                            </Field>
                        </div>
                        <Field label="Follow up on the next payment (optional)" hint="You'll see “follow-up due” on that day.">
                            <Input type="date" value={nextFollowUp} min={todayIso()} onChange={(e) => setNextFollowUp(e.target.value)} />
                        </Field>
                    </fieldset>
                )}

                <Field label="Notes (optional)" error={errors.notes}>
                    <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Colours, sizes, delivery date, terms agreed…" />
                </Field>

                {message && <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">{message}</p>}
                <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                        Cancel
                    </Button>
                    <Button type="submit" disabled={saving}>
                        {saving ? "Saving…" : editing ? "Save changes" : "Save order"}
                    </Button>
                </div>
            </form>
        </DialogContent>
    );
}
