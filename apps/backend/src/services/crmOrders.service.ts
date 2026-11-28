// src/services/crmOrders.service.ts — orders a school confirmed, and every payment / follow-up logged against them.
//
// The money rules, in one place:
//   • paid and balance are always ADDED UP from the ledger, never stored, so they cannot drift;
//   • ledger entries are never edited or deleted — a wrong one is voided with a reason and stays visible;
//   • a payment can never be larger than what is still pending on the order;
//   • an order can't be reduced below what has already been received, and can't be cancelled while money is against it.
import { isValidObjectId, type Types } from "mongoose";
import {
    findDistrict,
    isMoneyEntry,
    type ActorDTO,
    type CreateOrderEntryInput,
    type CreateOrderInput,
    type DistrictPlanDTO,
    type OrderEntryDTO,
    type OrderOverviewDTO,
    type OrderPayStatus,
    type SchoolOrderDTO,
    type SetDistrictImportantInput,
    type UpdateOrderInput,
} from "@robago/shared";
import { DistrictPlan, OrderEntry, School, SchoolOrder } from "../models/School.model.js";
import { ApiError } from "../utils/ApiError.js";

const round2 = (n: number) => Math.round(n * 100) / 100;
const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

// ---- the maths (pure, so it can be tested) --------------------------------------------------------------------

export interface EntryLike {
    kind: string;
    amount: number;
    date: string;
    createdAt: Date | string;
    nextFollowUp: string;
    void: unknown;
}
export interface OrderLike {
    amount: number;
    nextFollowUp: string;
    cancelled: unknown;
}

const newestFirst = (a: EntryLike, b: EntryLike) =>
    b.date.localeCompare(a.date) || String(b.createdAt).localeCompare(String(a.createdAt));

/** Paid, balance, status, last payment and the next chase date for one order. */
export function summarizeOrder(order: OrderLike, entries: EntryLike[]) {
    const live = entries.filter((e) => !e.void);
    const money = live.filter((e) => isMoneyEntry(e.kind as "advance" | "payment" | "followup"));
    const paid = round2(money.reduce((s, e) => s + e.amount, 0));
    // A cancelled order is owed nothing, whatever its value was.
    const balance = order.cancelled ? 0 : round2(order.amount - paid);
    const status: OrderPayStatus = order.cancelled ? "cancelled" : balance <= 0 ? "paid" : paid > 0 ? "partial" : "unpaid";
    const last = [...money].sort(newestFirst)[0];
    // The most recent entry decides when to chase next. With no entries yet, the date set on the order is used.
    const latest = [...live].sort(newestFirst)[0];
    const chase = latest ? latest.nextFollowUp : order.nextFollowUp;
    return {
        paid,
        balance,
        status,
        lastPayment: last ? { date: last.date, amount: last.amount } : null,
        nextFollowUp: status === "cancelled" || status === "paid" ? "" : (chase ?? ""),
    };
}

// ---- DTOs -----------------------------------------------------------------------------------------------------

interface OrderRow {
    _id: Types.ObjectId;
    schoolId: Types.ObjectId;
    orderDate: string;
    title: string;
    quantity: number | null;
    amount: number;
    dueDate: string;
    notes: string;
    nextFollowUp: string;
    createdBy: ActorDTO;
    createdAt: Date;
    cancelled?: { at: Date; by: ActorDTO; reason: string } | null;
}
interface EntryRow {
    _id: Types.ObjectId;
    orderId: Types.ObjectId;
    schoolId: Types.ObjectId;
    kind: string;
    amount: number;
    date: string;
    method: string;
    reference: string;
    note: string;
    nextFollowUp: string;
    by: ActorDTO;
    createdAt: Date;
    void?: { at: Date; by: ActorDTO; reason: string } | null;
}

const toEntryDTO = (e: EntryRow): OrderEntryDTO => ({
    id: String(e._id),
    orderId: String(e.orderId),
    schoolId: String(e.schoolId),
    kind: e.kind as OrderEntryDTO["kind"],
    amount: e.amount,
    date: e.date,
    method: e.method as OrderEntryDTO["method"],
    reference: e.reference,
    note: e.note,
    nextFollowUp: e.nextFollowUp,
    by: e.by,
    createdAt: e.createdAt.toISOString(),
    void: e.void ? { at: e.void.at.toISOString(), by: e.void.by, reason: e.void.reason } : null,
});

function toOrderDTO(o: OrderRow, entries: EntryRow[]): SchoolOrderDTO {
    const sum = summarizeOrder(
        { amount: o.amount, nextFollowUp: o.nextFollowUp, cancelled: o.cancelled },
        entries.map((e) => ({ ...e, void: e.void })),
    );
    return {
        id: String(o._id),
        schoolId: String(o.schoolId),
        orderDate: o.orderDate,
        title: o.title,
        quantity: o.quantity ?? null,
        amount: o.amount,
        dueDate: o.dueDate,
        notes: o.notes,
        createdBy: o.createdBy,
        createdAt: o.createdAt.toISOString(),
        cancelled: o.cancelled ? { at: o.cancelled.at.toISOString(), by: o.cancelled.by, reason: o.cancelled.reason } : null,
        ...sum,
        // Oldest first: reads like a statement.
        entries: [...entries]
            .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.getTime() - b.createdAt.getTime())
            .map(toEntryDTO),
    };
}

// ---- reading --------------------------------------------------------------------------------------------------

const assertObjectId = (id: string, what: string) => {
    if (!isValidObjectId(id)) throw ApiError.notFound(`${what} not found`);
};

/** A school's orders, newest first, each with its full ledger. */
export async function getOrdersForSchool(schoolId: Types.ObjectId | string): Promise<SchoolOrderDTO[]> {
    const orders = (await SchoolOrder.find({ schoolId }).sort({ orderDate: -1, _id: -1 }).lean()) as unknown as OrderRow[];
    if (!orders.length) return [];
    const entries = (await OrderEntry.find({ orderId: { $in: orders.map((o) => o._id) } }).lean()) as unknown as EntryRow[];
    return orders.map((o) =>
        toOrderDTO(
            o,
            entries.filter((e) => String(e.orderId) === String(o._id)),
        ),
    );
}

/** Every order across all schools (for the payments screen and its exports), newest first. */
export async function listOrderOverview(): Promise<OrderOverviewDTO[]> {
    const orders = (await SchoolOrder.find().sort({ orderDate: -1, _id: -1 }).lean()) as unknown as OrderRow[];
    if (!orders.length) return [];
    const [entries, schools] = await Promise.all([
        OrderEntry.find({ orderId: { $in: orders.map((o) => o._id) } }).lean() as unknown as Promise<EntryRow[]>,
        School.find({ _id: { $in: [...new Set(orders.map((o) => String(o.schoolId)))] } }),
    ]);
    const bySchool = new Map(schools.map((s) => [String(s._id), s]));
    return orders.flatMap((o) => {
        const school = bySchool.get(String(o.schoolId));
        if (!school) return []; // the school was removed; nothing sensible to show
        const { entries: _drop, ...dto } = toOrderDTO(
            o,
            entries.filter((e) => String(e.orderId) === String(o._id)),
        );
        void _drop;
        return [
            {
                ...dto,
                school: {
                    id: String(school._id),
                    name: school.name,
                    state: (school.state ?? "Tamil Nadu") as OrderOverviewDTO["school"]["state"],
                    district: school.district,
                    place: school.place,
                },
            },
        ];
    });
}

// ---- writing --------------------------------------------------------------------------------------------------

/** Create an order, optionally with the advance received when it was confirmed. Returns the school's id. */
export async function createOrder(schoolId: string, input: CreateOrderInput, actor: ActorDTO): Promise<string> {
    assertObjectId(schoolId, "School");
    if (!(await School.exists({ _id: schoolId }))) throw ApiError.notFound("School not found");
    const { advance, nextFollowUp = "", ...fields } = input;
    if (advance && advance.amount > input.amount) {
        throw ApiError.badRequest(`The advance (${inr(advance.amount)}) is more than the order (${inr(input.amount)}).`, {
            advance: "The advance can't be more than the order value",
        });
    }
    const order = await SchoolOrder.create({ ...fields, schoolId, nextFollowUp, createdBy: actor });
    if (advance) {
        await OrderEntry.create({
            orderId: order._id,
            schoolId,
            kind: "advance",
            amount: advance.amount,
            date: advance.date,
            method: advance.method,
            reference: advance.reference,
            note: advance.note,
            nextFollowUp,
            by: actor,
        });
    }
    return schoolId;
}

async function loadOrder(orderId: string) {
    assertObjectId(orderId, "Order");
    const order = await SchoolOrder.findById(orderId);
    if (!order) throw ApiError.notFound("Order not found");
    return order;
}

async function paidSoFar(orderId: unknown): Promise<number> {
    const rows = await OrderEntry.find({ orderId, void: null, kind: { $ne: "followup" } }).select("amount").lean();
    return round2(rows.reduce((s, r) => s + r.amount, 0));
}

export async function updateOrder(orderId: string, input: UpdateOrderInput): Promise<string> {
    const order = await loadOrder(orderId);
    if (order.cancelled) throw ApiError.conflict("This order was cancelled and can't be changed.");
    if (input.amount !== undefined) {
        const paid = await paidSoFar(order._id);
        if (input.amount < paid) {
            throw ApiError.badRequest(
                `${inr(paid)} has already been received, so the order can't be less than that. Void a payment first if it was a mistake.`,
                { amount: `Can't be less than the ${inr(paid)} already received` },
            );
        }
    }
    Object.assign(order, input);
    await order.save();
    return String(order.schoolId);
}

export async function cancelOrder(orderId: string, reason: string, actor: ActorDTO): Promise<string> {
    const order = await loadOrder(orderId);
    if (order.cancelled) throw ApiError.conflict("This order is already cancelled.");
    const paid = await paidSoFar(order._id);
    if (paid > 0) {
        throw ApiError.badRequest(
            `${inr(paid)} has been received against this order. Void those payments first (with a reason), or keep the order.`,
        );
    }
    order.cancelled = { at: new Date(), by: actor, reason };
    await order.save();
    return String(order.schoolId);
}

/** Log an advance, a payment, or a follow-up call. */
export async function addOrderEntry(orderId: string, input: CreateOrderEntryInput, actor: ActorDTO): Promise<string> {
    const order = await loadOrder(orderId);
    if (order.cancelled) throw ApiError.conflict("This order was cancelled — nothing more can be logged against it.");
    if (isMoneyEntry(input.kind)) {
        const pending = round2(order.amount - (await paidSoFar(order._id)));
        if (input.amount > pending + 0.004) {
            throw ApiError.badRequest(
                pending > 0
                    ? `${inr(input.amount)} is more than the ${inr(pending)} still pending on this order. Raise the order value first if they ordered more.`
                    : "This order is already fully paid.",
                { amount: pending > 0 ? `Only ${inr(pending)} is pending` : "Already fully paid" },
            );
        }
    }
    await OrderEntry.create({ ...input, orderId: order._id, schoolId: order.schoolId, by: actor });
    return String(order.schoolId);
}

/** A wrong entry is never deleted: it is struck out with a reason and stays in the history. */
export async function voidOrderEntry(entryId: string, reason: string, actor: ActorDTO): Promise<string> {
    assertObjectId(entryId, "Entry");
    const entry = await OrderEntry.findById(entryId);
    if (!entry) throw ApiError.notFound("Entry not found");
    if (entry.void) throw ApiError.conflict(`Already voided by ${entry.void.by?.name ?? "someone"}.`);
    entry.void = { at: new Date(), by: actor, reason };
    await entry.save();
    return String(entry.schoolId);
}

// ---- district plan --------------------------------------------------------------------------------------------

export async function listDistrictPlan(): Promise<DistrictPlanDTO[]> {
    const rows = await DistrictPlan.find({ important: true }).lean();
    return rows.map((r) => ({ state: r.state as DistrictPlanDTO["state"], district: r.district, important: true }));
}

/** Star / un-star a district. The name must be a real district of that state. */
export async function setDistrictImportant(input: SetDistrictImportantInput): Promise<DistrictPlanDTO[]> {
    const found = findDistrict(input.district);
    if (!found || found.state !== input.state) {
        throw ApiError.badRequest(`"${input.district}" isn't a district of ${input.state}.`, { district: "Pick a district from the list" });
    }
    if (input.important) {
        await DistrictPlan.updateOne(
            { state: found.state, district: found.name },
            { $set: { important: true } },
            { upsert: true },
        );
    } else {
        await DistrictPlan.deleteOne({ state: found.state, district: found.name });
    }
    return listDistrictPlan();
}
