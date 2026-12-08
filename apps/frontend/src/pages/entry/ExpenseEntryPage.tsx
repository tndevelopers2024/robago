// For people who record spending but don't see it: one button, the same quick-add panel, no lists and no totals.
import { useState } from "react";
import { Plus, ReceiptText } from "lucide-react";
import { Button } from "@/components/ui/button";
import AddExpenseDialog from "@/pages/expenses/AddExpenseDialog";

export default function ExpenseEntryPage() {
    const [adding, setAdding] = useState(false);
    const [month] = useState(() => new Date());
    return (
        <div className="grid place-items-center px-4 py-16 text-center">
            <span className="grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
                <ReceiptText className="size-7" />
            </span>
            <h2 className="mt-4 text-xl font-semibold">Add expenses</h2>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                Record what was spent. If something was entered wrongly, ask an admin to correct it.
            </p>
            <Button size="lg" className="mt-5 gap-1.5" onClick={() => setAdding(true)}>
                <Plus /> Add expense
            </Button>
            <AddExpenseDialog open={adding} onOpenChange={setAdding} month={month} />
        </div>
    );
}
