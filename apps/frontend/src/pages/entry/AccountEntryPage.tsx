// For people who record account entries but don't see balances: pick a name (or add one) and type the amount.
import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import { AccountKind, type EntryType, type PartyDTO } from "@robago/shared";
import * as api from "@/api/accounts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { getErrorMessage } from "@/lib/errors";
import { parseAmount } from "@/lib/staff/calc";
import { cn } from "@/lib/utils";

const KINDS = [
    { id: AccountKind.Creditor, label: "Creditors · to pay", one: "creditor" },
    { id: AccountKind.Debtor, label: "Debtors · to collect", one: "debtor" },
];
const SELECT = "border-input h-9 w-full rounded-md border bg-transparent px-3 text-sm";

export default function AccountEntryPage() {
    const parties = useQuery({ queryKey: ["accounts", "parties"], queryFn: api.getParties });
    const [kind, setKind] = useState<AccountKind>(AccountKind.Creditor);
    const [search, setSearch] = useState("");
    const [name, setName] = useState("");
    const [picked, setPicked] = useState<PartyDTO | null>(null);
    const current = KINDS.find((k) => k.id === kind)!;
    const shown = (parties.data ?? []).filter(
        (p) => p.kind === kind && p.name.toLowerCase().includes(search.trim().toLowerCase()),
    );

    const addName = async (e: FormEvent) => {
        e.preventDefault();
        if (!name.trim()) return;
        try {
            await api.createAccount({ name: name.trim(), kind });
            setName("");
            await parties.refetch();
            toast.success(`Added ${current.one}`);
        } catch (err) {
            toast.error(getErrorMessage(err, "Couldn't add that name."));
        }
    };

    return (
        <div className="mx-auto w-full max-w-2xl space-y-3 px-3 py-4">
            <div className="grid grid-cols-2 rounded-xl border bg-card p-1" role="group" aria-label="Which list">
                {KINDS.map((k) => (
                    <button
                        key={k.id}
                        type="button"
                        aria-pressed={kind === k.id}
                        onClick={() => setKind(k.id)}
                        className={cn(
                            "rounded-lg py-2 text-sm font-medium",
                            kind === k.id ? "bg-primary text-primary-foreground" : "text-muted-foreground",
                        )}
                    >
                        {k.label}
                    </button>
                ))}
            </div>
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search a name…" />
            <ul className="divide-y rounded-2xl border bg-card">
                {shown.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                        <span className="min-w-0 truncate text-sm font-medium">{p.name}</span>
                        <Button size="sm" variant="outline" onClick={() => setPicked(p)}>
                            Add entry
                        </Button>
                    </li>
                ))}
                {!parties.isPending && shown.length === 0 && (
                    <li className="px-4 py-8 text-center text-sm text-muted-foreground">
                        {parties.isError ? "Couldn't load the names." : "No names here yet."}
                    </li>
                )}
            </ul>
            <form onSubmit={addName} className="flex gap-2">
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={`New ${current.one} name`} />
                <Button type="submit">Add name</Button>
            </form>
            <Dialog open={Boolean(picked)} onOpenChange={(o) => !o && setPicked(null)}>
                {picked && <EntryForm key={picked.id} party={picked} onDone={() => setPicked(null)} />}
            </Dialog>
        </div>
    );
}

function EntryForm({ party, onDone }: { party: PartyDTO; onDone: () => void }) {
    const paying = party.kind === AccountKind.Creditor;
    const [type, setType] = useState<EntryType>("payment");
    const [amount, setAmount] = useState("");
    const [date, setDate] = useState(() => format(new Date(), "yyyy-MM-dd"));
    const [note, setNote] = useState("");
    const [saving, setSaving] = useState(false);
    const value = parseAmount(amount) ?? 0;

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!(value > 0) || saving) return;
        setSaving(true);
        try {
            await api.addEntry(party.id, { type, amount: value, date, note: note.trim() || undefined });
            toast.success(`Saved for ${party.name}`);
            onDone();
        } catch (err) {
            toast.error(getErrorMessage(err, "Couldn't save. Please try again."));
            setSaving(false);
        }
    };

    return (
        <DialogContent className="sm:max-w-md">
            <DialogHeader>
                <DialogTitle>{party.name}</DialogTitle>
                <DialogDescription>Record a payment or a new amount.</DialogDescription>
            </DialogHeader>
            <form onSubmit={submit} className="space-y-3">
                <select value={type} onChange={(e) => setType(e.target.value as EntryType)} className={SELECT} aria-label="Entry type">
                    <option value="payment">{paying ? "Payment made" : "Payment received"}</option>
                    <option value="charge">{paying ? "New bill" : "New amount owed"}</option>
                </select>
                <Input autoFocus inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount (₹)" />
                <Input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Date" />
                <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" />
                <Button type="submit" className="w-full" disabled={!(value > 0) || saving}>
                    {saving ? "Saving…" : "Save"}
                </Button>
            </form>
        </DialogContent>
    );
}
