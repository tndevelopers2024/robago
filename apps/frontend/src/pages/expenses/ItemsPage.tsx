// src/pages/expenses/ItemsPage.tsx — the list of things you spend on; add new ones, rename, archive.
import { useMemo, useState, type FormEvent } from "react";
import { format } from "date-fns";
import { Archive, ArchiveRestore, Check, ChevronRight, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import type { ExpenseItemDTO, ExpenseType } from "@robago/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { getErrorMessage } from "@/lib/errors";
import { monthKey, rupees, spendByItem, TYPE_COLOR, TYPES, UNSPECIFIED } from "@/lib/expenses/calc";
import { expenseActions, useExpenseItems, useExpenses } from "@/lib/expenses/store";
import { cn } from "@/lib/utils";
import { useExpensesContext } from "./expensesContext";

export default function ItemsPage() {
    const { month } = useExpensesContext();
    const itemsQ = useExpenseItems();
    const entriesQ = useExpenses(monthKey(month));
    const items = useMemo(() => itemsQ.data ?? [], [itemsQ.data]);
    const spend = useMemo(
        // Heads carry their sub-items' money too; each sub-item also has its own figure.
        () =>
            new Map(
                spendByItem(entriesQ.data ?? [], items).flatMap((r) => [
                    ...r.parts.filter((p) => p.id !== r.item.id).map((p): [string, number] => [p.id, p.total]),
                    [r.item.id, r.total] as [string, number],
                ]),
            ),
        [entriesQ.data, items],
    );

    if (itemsQ.isPending) return <Skeleton className="h-96 w-full rounded-2xl" />;

    return (
        <div className="grid gap-4 lg:grid-cols-2">
            {TYPES.map((t) => (
                <Column
                    key={t}
                    type={t}
                    items={items.filter((i) => i.type === t)}
                    spend={spend}
                    monthLabel={format(month, "MMM")}
                />
            ))}
        </div>
    );
}

function Column({
    type,
    items,
    spend,
    monthLabel,
}: {
    type: ExpenseType;
    items: ExpenseItemDTO[];
    spend: Map<string, number>;
    monthLabel: string;
}) {
    const [name, setName] = useState("");
    const [error, setError] = useState<string | null>(null);

    const add = async (e: FormEvent) => {
        e.preventDefault();
        if (!name.trim()) return;
        try {
            await expenseActions.createItem({ name: name.trim(), type });
            setName("");
            setError(null);
        } catch (err) {
            setError(getErrorMessage(err, "Couldn't add that item."));
        }
    };

    const [openId, setOpenId] = useState<string | null>(null);
    const sorted = items.filter((i) => !i.parentId).sort((a, b) => Number(b.active) - Number(a.active));
    return (
        <section className="rounded-2xl border bg-card shadow-xs">
            <header className="flex items-center gap-2 border-b px-4 py-3.5">
                <span className="size-3 rounded-[3px]" style={{ background: TYPE_COLOR[type] }} />
                <h2 className="font-heading text-base font-semibold">{type} expenses</h2>
                <span className="ml-auto text-xs text-muted-foreground">
                    {items.filter((i) => i.active && !i.parentId).length} items
                </span>
            </header>
            <form onSubmit={add} className="flex gap-2 border-b p-3">
                <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={`New ${type.toLowerCase()} item, e.g. ${type === "General" ? "Biscuits" : "Insurance"}`}
                    className="h-10"
                />
                <Button type="submit" className="h-10 gap-1.5">
                    <Plus /> Add
                </Button>
            </form>
            {error && (
                <p
                    role="alert"
                    className="mx-3 mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm font-medium text-destructive"
                >
                    {error}
                </p>
            )}
            <ul className="divide-y">
                {sorted.map((i) => (
                    <HeadRow
                        key={i.id}
                        head={i}
                        subs={items.filter((x) => x.parentId === i.id)}
                        spend={spend}
                        monthLabel={monthLabel}
                        open={openId === i.id}
                        onToggle={() => setOpenId(openId === i.id ? null : i.id)}
                    />
                ))}
            </ul>
        </section>
    );
}

/** A head: its total (sub-items included), opening to the sub-items and a box to add another. */
function HeadRow({
    head,
    subs,
    spend,
    monthLabel,
    open,
    onToggle,
}: {
    head: ExpenseItemDTO;
    subs: ExpenseItemDTO[];
    spend: Map<string, number>;
    monthLabel: string;
    open: boolean;
    onToggle: () => void;
}) {
    const [name, setName] = useState("");
    const total = spend.get(head.id) ?? 0;
    if (head.system) {
        return (
            <li>
                <ItemRow
                    item={head}
                    amount={total}
                    monthLabel={monthLabel}
                    lead={<span className="size-7 shrink-0" />}
                />
            </li>
        );
    }

    const own = total - subs.reduce((s, c) => s + (spend.get(c.id) ?? 0), 0);
    const add = async (e: FormEvent) => {
        e.preventDefault();
        if (!name.trim()) return;
        try {
            await expenseActions.createItem({
                name: name.trim(),
                type: head.type,
                parentId: head.id,
            });
            setName("");
        } catch (err) {
            toast.error(getErrorMessage(err, "Couldn't add that."));
        }
    };

    return (
        <li>
            <ItemRow
                item={head}
                amount={total}
                monthLabel={monthLabel}
                count={subs.length}
                lead={
                    <button
                        type="button"
                        aria-expanded={open}
                        aria-label={`${open ? "Collapse" : "Expand"} ${head.name}`}
                        onClick={onToggle}
                        className="grid size-7 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted"
                    >
                        <ChevronRight className={cn("size-4 transition-transform", open && "rotate-90")} />
                    </button>
                }
            />
            {open && (
                <div className="border-t bg-muted/30 py-2 pl-7">
                    <ul>
                        {subs.map((c) => (
                            <li key={c.id}>
                                <ItemRow item={c} amount={spend.get(c.id) ?? 0} monthLabel={monthLabel} />
                            </li>
                        ))}
                    </ul>
                    {subs.length > 0 && own > 0 && (
                        <p className="flex justify-between gap-2 px-4 py-2 text-sm text-muted-foreground">
                            <span>{UNSPECIFIED}</span>
                            <span className="tabular-nums">{rupees(own)}</span>
                        </p>
                    )}
                    <form onSubmit={add} className="flex gap-2 px-4 pt-1 pb-1">
                        <Input
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder={`Add under ${head.name} (vendor or vehicle)`}
                            aria-label={`New sub-item under ${head.name}`}
                            className="h-9 bg-card"
                        />
                        <Button type="submit" size="sm" variant="outline" className="h-9 gap-1.5">
                            <Plus /> Add
                        </Button>
                    </form>
                </div>
            )}
        </li>
    );
}

function ItemRow({
    item,
    amount,
    monthLabel,
    lead,
    count = 0,
}: {
    item: ExpenseItemDTO;
    amount: number;
    monthLabel: string;
    /** Expand button (or spacer) in front of a head. */
    lead?: React.ReactNode;
    /** Number of sub-items. */
    count?: number;
}) {
    const [editing, setEditing] = useState(false);
    const [text, setText] = useState(item.name);
    const [confirm, setConfirm] = useState(false);

    const fail = (err: unknown, fallback: string) => toast.error(getErrorMessage(err, fallback));
    const rename = async () => {
        const next = text.trim();
        if (!next || next === item.name) return setEditing(false);
        try {
            await expenseActions.updateItem(item.id, { name: next });
            setEditing(false);
        } catch (err) {
            fail(err, "Couldn't rename.");
        }
    };

    if (item.system) {
        // Maintained by Robago: shows what it came to, with nothing to rename, archive or delete.
        return (
            <div className="flex items-center gap-2 bg-muted/30 px-3 py-2.5">
                {lead}
                <span className="min-w-0 flex-1 truncate text-sm font-medium">
                    {item.name}
                    <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary uppercase">
                        Automatic · from Staff
                    </span>
                </span>
                <span className="shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                    {amount > 0 ? (
                        <>
                            <b className="text-sm font-semibold text-foreground">{rupees(amount)}</b> in {monthLabel}
                        </>
                    ) : (
                        "—"
                    )}
                </span>
            </div>
        );
    }

    return (
        <div className={cn("flex items-center gap-2 py-2.5", lead ? "px-3" : "px-4", !item.active && "bg-muted/30")}>
            {lead}
            {editing ? (
                <Input
                    autoFocus
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter") void rename();
                        if (e.key === "Escape") setEditing(false);
                    }}
                    className="h-9 flex-1"
                />
            ) : (
                <span
                    className={cn(
                        "min-w-0 flex-1 truncate text-sm font-medium",
                        !item.active && "text-muted-foreground",
                    )}
                >
                    {item.name}
                    {count > 0 && (
                        <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                            {count}
                        </span>
                    )}
                    {!item.active && (
                        <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground uppercase">
                            Archived
                        </span>
                    )}
                </span>
            )}
            {!editing && (
                <span className="shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                    {amount > 0 ? (
                        <>
                            <b className="text-sm font-semibold text-foreground">{rupees(amount)}</b> in {monthLabel}
                        </>
                    ) : (
                        "—"
                    )}
                </span>
            )}
            <div className="flex shrink-0 items-center">
                {editing ? (
                    <>
                        <IconBtn label="Save name" onClick={() => void rename()}>
                            <Check />
                        </IconBtn>
                        <IconBtn
                            label="Cancel"
                            onClick={() => {
                                setEditing(false);
                                setText(item.name);
                            }}
                        >
                            <X />
                        </IconBtn>
                    </>
                ) : confirm ? (
                    <>
                        <Button
                            size="sm"
                            variant="destructive"
                            className="h-8"
                            onClick={() =>
                                void expenseActions.deleteItem(item.id).catch((err) => {
                                    setConfirm(false);
                                    fail(err, "Couldn't delete.");
                                })
                            }
                        >
                            Delete
                        </Button>
                        <IconBtn label="Cancel" onClick={() => setConfirm(false)}>
                            <X />
                        </IconBtn>
                    </>
                ) : (
                    <>
                        <IconBtn label="Rename" onClick={() => setEditing(true)}>
                            <Pencil />
                        </IconBtn>
                        <IconBtn
                            label={item.active ? "Archive" : "Restore"}
                            onClick={() =>
                                void expenseActions
                                    .updateItem(item.id, { active: !item.active })
                                    .catch((err) => fail(err, "Couldn't update."))
                            }
                        >
                            {item.active ? <Archive /> : <ArchiveRestore />}
                        </IconBtn>
                        <IconBtn label="Delete (only if unused)" onClick={() => setConfirm(true)}>
                            <Trash2 />
                        </IconBtn>
                    </>
                )}
            </div>
        </div>
    );
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
    return (
        <button
            type="button"
            title={label}
            aria-label={label}
            onClick={onClick}
            className="grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground [&_svg]:size-4"
        >
            {children}
        </button>
    );
}
