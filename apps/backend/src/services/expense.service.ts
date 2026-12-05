// src/services/expense.service.ts
import { isValidObjectId, type HydratedDocument, type Types } from "mongoose";
import {
    EXPENSE_DEFAULT_ITEMS,
    type CreateExpenseInput,
    type CreateExpenseItemInput,
    type ExpenseDTO,
    type ExpenseItemDTO,
    type ExpenseTotalDTO,
    type UpdateExpenseInput,
    type UpdateExpenseItemInput,
} from "@robago/shared";
import { Expense, ExpenseItem } from "../models/Expense.model.js";
import { ApiError } from "../utils/ApiError.js";
import { lastDayOf, salaryByMonth } from "./salaryExpense.service.js";

const keyOf = (name: string) => name.trim().toLowerCase();
// Names are unique among siblings: two heads may each have their own sub-item with the same name.
const nameKeyOf = (name: string, parentId?: unknown) => (parentId ? `${String(parentId)}>${keyOf(name)}` : keyOf(name));

type ItemDoc = HydratedDocument<{
    name: string;
    nameKey: string;
    type: string;
    active: boolean;
    system?: boolean;
    parentId?: Types.ObjectId | null;
}>;
const toItemDTO = (i: ItemDoc): ExpenseItemDTO => ({
    id: i.id as string,
    name: i.name,
    type: i.type as ExpenseItemDTO["type"],
    active: i.active,
    system: Boolean(i.system),
    ...(i.parentId ? { parentId: String(i.parentId) } : {}),
});

type ExpenseDoc = HydratedDocument<{
    date: string;
    month: string;
    itemId: unknown;
    amount: number;
    note: string;
}>;
const toExpenseDTO = (e: ExpenseDoc): ExpenseDTO => ({
    id: e.id as string,
    date: e.date,
    itemId: String(e.itemId),
    amount: e.amount,
    note: e.note,
});

// ---- heads --------------------------------------------------------------------------------------

/** First use: create the starting list of heads, but only if there are none at all. */
async function ensureDefaultItems() {
    if (await ExpenseItem.exists({})) return;
    const docs = EXPENSE_DEFAULT_ITEMS.flatMap(({ type, names }) =>
        names.map((name) => ({ name, nameKey: keyOf(name), type })),
    );
    try {
        await ExpenseItem.insertMany(docs, { ordered: false });
    } catch (err) {
        // Two first requests racing: the unique index makes the loser's inserts fail harmlessly.
        if (!(typeof err === "object" && err !== null && "code" in err && err.code === 11000)) throw err;
    }
}

const isDuplicateKey = (err: unknown) => typeof err === "object" && err !== null && "code" in err && err.code === 11000;

const SALARY_ITEM_NAMES = ["Staff salaries", "Staff salaries (auto)"];

/**
 * The automatic "Staff salaries" head (Operational). Created the first time it is needed, so existing databases pick it
 * up with no migration. If someone already made an item with that exact name, the second name is used so nothing
 * they typed is ever mixed with the automatic figure.
 */
async function ensureSalaryItem(): Promise<ItemDoc> {
    await ensureDefaultItems(); // first, so a brand-new database still gets its normal starting list
    const found = await ExpenseItem.findOne({ system: true });
    if (found) return found;
    for (const name of SALARY_ITEM_NAMES) {
        try {
            return await ExpenseItem.create({
                name,
                nameKey: keyOf(name),
                type: "Operational",
                system: true,
            });
        } catch (err) {
            if (!isDuplicateKey(err)) throw err;
            const raced = await ExpenseItem.findOne({ system: true }); // another request just made it
            if (raced) return raced;
        }
    }
    throw new Error("Couldn't set up the staff salaries item");
}

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/** Defaults first, then anything added later — i.e. creation order. */
export async function listItems(): Promise<ExpenseItemDTO[]> {
    await ensureSalaryItem();
    return (await ExpenseItem.find().sort({ _id: 1 })).map(toItemDTO);
}

export async function createItem(input: CreateExpenseItemInput): Promise<ExpenseItemDTO> {
    let type = input.type;
    if (input.parentId) {
        const parent = await ExpenseItem.findById(input.parentId);
        if (!parent) throw ApiError.notFound("The item to add this under no longer exists");
        if (parent.system) throw ApiError.badRequest("Staff salaries are automatic and can't have sub-items.");
        if (parent.parentId) throw ApiError.badRequest("Sub-items can't have their own sub-items.");
        type = parent.type as typeof type;
    }
    const nameKey = nameKeyOf(input.name, input.parentId);
    const existing = await ExpenseItem.findOne({ type, nameKey });
    if (existing) {
        const where = input.parentId ? "here" : `under ${type} expenses`;
        throw ApiError.conflict(`"${existing.name}" already exists ${where}`, {
            name: "This item already exists",
        });
    }
    return toItemDTO(
        await ExpenseItem.create({
            name: input.name,
            nameKey,
            type,
            parentId: input.parentId ?? null,
        }),
    );
}

export async function updateItem(id: string, input: UpdateExpenseItemInput): Promise<ExpenseItemDTO> {
    if (!isValidObjectId(id)) throw ApiError.notFound("Item not found");
    const item = await ExpenseItem.findById(id);
    if (!item) throw ApiError.notFound("Item not found");
    if (item.system) throw ApiError.badRequest("Staff salaries are maintained automatically and can't be changed.");
    if (input.name !== undefined) {
        const nameKey = nameKeyOf(input.name, item.parentId);
        const clash = await ExpenseItem.findOne({
            type: item.type,
            nameKey,
            _id: { $ne: item._id },
        });
        if (clash)
            throw ApiError.conflict(`"${clash.name}" already exists`, {
                name: "This item already exists",
            });
        item.name = input.name;
        item.nameKey = nameKey;
    }
    if (input.active !== undefined) item.active = input.active;
    await item.save();
    return toItemDTO(item);
}

/** A head with entries can't be deleted (it would orphan history) — archive it instead. */
export async function deleteItem(id: string): Promise<void> {
    if (!isValidObjectId(id)) throw ApiError.notFound("Item not found");
    if (await ExpenseItem.exists({ _id: id, system: true })) {
        throw ApiError.badRequest("Staff salaries are maintained automatically and can't be deleted.");
    }
    if (await ExpenseItem.exists({ parentId: id })) {
        throw ApiError.conflict("This item has sub-items. Delete or archive those first.");
    }
    if (await Expense.exists({ itemId: id })) {
        throw ApiError.conflict("This item has expenses recorded. Archive it instead of deleting.");
    }
    const res = await ExpenseItem.findByIdAndDelete(id);
    if (!res) throw ApiError.notFound("Item not found");
}

// ---- entries ------------------------------------------------------------------------------------

const SALARY_TYPED_MSG = "Staff salaries are added automatically from the Staff page — they can't be typed in here.";

async function assertItem(itemId: string) {
    const item = await ExpenseItem.findById(itemId).select("system");
    if (!item)
        throw ApiError.badRequest("Unknown expense item", {
            itemId: "Pick an item from the list",
        });
    if (item.system) throw ApiError.badRequest(SALARY_TYPED_MSG, { itemId: SALARY_TYPED_MSG });
}

/** The month's typed-in entries, plus one read-only line for staff salaries worked out from the Staff data. */
export async function listExpenses(month: string): Promise<ExpenseDTO[]> {
    const [typed, salaryItem, salary] = await Promise.all([
        Expense.find({ month }).sort({ date: 1, _id: 1 }),
        ensureSalaryItem(),
        salaryByMonth(month, month),
    ]);
    const entries = typed.map(toExpenseDTO);
    const s = salary.get(month);
    if (s && s.total > 0) {
        entries.push({
            id: `salary-${month}`,
            date: lastDayOf(month),
            itemId: String(salaryItem._id),
            amount: s.total,
            note: `Automatic from Staff · ${s.staff} ${s.staff === 1 ? "person" : "people"} · salaries ${inr(s.gross)}${s.leaveCut ? ` less leave ${inr(s.leaveCut)}` : ""}`,
            auto: true,
        });
    }
    return entries;
}

export async function createExpense(input: CreateExpenseInput): Promise<ExpenseDTO> {
    await assertItem(input.itemId);
    const created = await Expense.create({
        date: input.date,
        month: input.date.slice(0, 7),
        itemId: input.itemId,
        amount: input.amount,
        note: input.note ?? "",
    });
    return toExpenseDTO(created);
}

/** Save many entries in one go. Every item must exist or nothing is saved. */
export async function createExpenses(inputs: CreateExpenseInput[]): Promise<ExpenseDTO[]> {
    const ids = [...new Set(inputs.map((i) => i.itemId))];
    if ((await ExpenseItem.countDocuments({ _id: { $in: ids } })) !== ids.length) {
        throw ApiError.badRequest("One or more items no longer exist", {
            entries: "Refresh and try again",
        });
    }
    if (await ExpenseItem.exists({ _id: { $in: ids }, system: true })) {
        throw ApiError.badRequest(SALARY_TYPED_MSG, { entries: SALARY_TYPED_MSG });
    }
    const created = await Expense.insertMany(
        inputs.map((i) => ({
            date: i.date,
            month: i.date.slice(0, 7),
            itemId: i.itemId,
            amount: i.amount,
            note: i.note ?? "",
        })),
    );
    return created.map((e) => toExpenseDTO(e as unknown as ExpenseDoc));
}

export async function updateExpense(id: string, input: UpdateExpenseInput): Promise<ExpenseDTO> {
    if (!isValidObjectId(id)) throw ApiError.notFound("Expense not found");
    if (input.itemId) await assertItem(input.itemId);
    const set: Record<string, unknown> = { ...input };
    if (input.date) set.month = input.date.slice(0, 7);
    const updated = await Expense.findByIdAndUpdate(id, { $set: set }, { new: true, runValidators: true });
    if (!updated) throw ApiError.notFound("Expense not found");
    return toExpenseDTO(updated);
}

export async function deleteExpense(id: string): Promise<void> {
    if (!isValidObjectId(id)) throw ApiError.notFound("Expense not found");
    if (!(await Expense.findByIdAndDelete(id))) throw ApiError.notFound("Expense not found");
}

/** Spending per item per month across a range — one row for each month × item that has any. */
export async function getTotals(from: string, to: string): Promise<ExpenseTotalDTO[]> {
    const rows = await Expense.aggregate<{
        _id: { month: string; itemId: unknown };
        total: number;
    }>([
        { $match: { month: { $gte: from, $lte: to } } },
        {
            $group: {
                _id: { month: "$month", itemId: "$itemId" },
                total: { $sum: "$amount" },
            },
        },
        { $sort: { "_id.month": 1 } },
    ]);
    const totals = rows.map((r) => ({
        month: r._id.month,
        itemId: String(r._id.itemId),
        total: r.total,
    }));

    // Staff salaries ride along as one more item, so every chart and sheet that reads these totals includes them.
    const [salaryItem, salary] = await Promise.all([ensureSalaryItem(), salaryByMonth(from, to)]);
    for (const s of salary.values()) {
        if (s.total > 0)
            totals.push({
                month: s.month,
                itemId: String(salaryItem._id),
                total: s.total,
            });
    }
    return totals.sort((a, b) => a.month.localeCompare(b.month));
}
