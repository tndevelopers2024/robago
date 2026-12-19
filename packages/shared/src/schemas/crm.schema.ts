// src/schemas/crm.schema.ts — school visits: schools, the visit log, and the prospects we have not approached yet.
import { z } from "zod";
import { PaymentMethod, SchoolBoard, SchoolSource, SchoolStage } from "../enums.js";
import { SOUTH_STATES, type SouthState } from "../states.js";
import { isoDateSchema } from "./staff.schema.js";
import type { ActorDTO } from "./accounts.schema.js";

const boardSchema = z.enum(Object.values(SchoolBoard) as [SchoolBoard, ...SchoolBoard[]]);
const stageSchema = z.enum(Object.values(SchoolStage) as [SchoolStage, ...SchoolStage[]]);
/** The stage a visit can leave a school in — a visit means it is no longer a prospect. */
const visitStageSchema = z.enum(
    Object.values(SchoolStage).filter((s) => s !== SchoolStage.Prospect) as [SchoolStage, ...SchoolStage[]],
);
const stateSchema = z.enum(SOUTH_STATES);
const optionalDate = z.union([isoDateSchema, z.literal("")]);
const optionalEmail = z.union([z.string().trim().max(160).pipe(z.email("Enter a valid email address")), z.literal("")]);
const text = (max: number) => z.string().trim().max(max);

// ---- a visit -------------------------------------------------------------------------------------------

export const logVisitSchema = z.object({
    date: isoDateSchema,
    metWith: text(160),
    /** Meeting output / Notes (optional). */
    outcome: text(2000).optional().default(""),
    /** Action to take next (optional). */
    actionToTake: text(2000).optional().default(""),
    stage: visitStageSchema,
    nextFollowUp: optionalDate,
});
export type LogVisitInput = z.infer<typeof logVisitSchema>;

export const updateVisitSchema = z
    .object({
        date: isoDateSchema,
        metWith: text(160),
        outcome: text(2000),
        actionToTake: text(2000),
        stage: visitStageSchema,
        nextFollowUp: optionalDate,
    })
    .partial();
export type UpdateVisitInput = z.infer<typeof updateVisitSchema>;

// ---- a school ------------------------------------------------------------------------------------------

const schoolFields = {
    name: z.string().trim().min(1, "School name is required").max(160),
    /** Tamil Nadu when left out. */
    state: stateSchema,
    district: z.string().trim().min(1, "District is required").max(80),
    place: text(80),
    board: boardSchema,
    studentCount: z.number().int().min(0).max(1_000_000).nullable(),
    studentNote: text(80),
    correspondent: text(120),
    /** Contact person's title / designation (e.g. Principal, Correspondent). */
    title: text(120).optional(),
    email: optionalEmail.optional(),
    /** Primary contact number. */
    phone: text(80),
    /** Secondary contact person and additional contact numbers. */
    contact2Name: text(120).optional(),
    contact2Title: text(120).optional(),
    contact2Email: optionalEmail.optional(),
    phone2: text(80).optional(),
    phone3: text(80).optional(),
    reference: text(120),
    notes: text(1000),
    /** Action to take next (optional, synced from latest visit when visited). */
    actionToTake: text(2000).optional(),
    /** Street address — used to find the school on the map. */
    address: text(300).optional(),
    /** Exact map pin (optional). Without it a school sits at its town. */
    lat: z.number().min(5).max(21).nullable().optional(),
    lng: z.number().min(72).max(86).nullable().optional(),
};

export const createSchoolSchema = z.object({
    ...schoolFields,
    state: stateSchema.optional(),
    /** Fill this in when you have already been to the school: the school is saved together with that first visit. */
    visit: logVisitSchema.optional(),
});
export type CreateSchoolInput = z.infer<typeof createSchoolSchema>;

export const updateSchoolSchema = z
    .object({
        ...schoolFields,
        stage: stageSchema,
        nextFollowUp: optionalDate,
        active: z.boolean(),
        /** Version the editor started from; a newer save by someone else is refused instead of overwritten. */
        expectedUpdatedAt: z.string(),
    })
    .partial();
export type UpdateSchoolInput = z.infer<typeof updateSchoolSchema>;

export const schoolListQuerySchema = z.object({
    /** "true" to include schools that were hidden (archived). */
    archived: z.enum(["true", "false"]).optional(),
});
export type SchoolListQuery = z.infer<typeof schoolListQuerySchema>;

// ---- what the API returns ------------------------------------------------------------------------------

export interface SchoolDTO {
    id: string;
    name: string;
    state: SouthState;
    district: string;
    place: string;
    board: SchoolBoard;
    studentCount: number | null;
    /** For counts that are not a clean number, e.g. "6000 kids & 1100". */
    studentNote: string;
    /** Exact map pin, or null when the school is placed by its town. */
    lat: number | null;
    lng: number | null;
    stage: SchoolStage;
    /** The outcome of the latest visit (empty for prospects). */
    status: string;
    /** Action to take next (from the latest visit, or school-level for prospects). */
    actionToTake: string;
    correspondent: string;
    title: string;
    email: string;
    contact2Name: string;
    contact2Title: string;
    contact2Email: string;
    metWith: string;
    phone: string;
    phone2: string;
    phone3: string;
    reference: string;
    notes: string;
    address: string;
    source: SchoolSource;
    firstVisitDate: string;
    lastVisitDate: string;
    nextFollowUp: string;
    visitCount: number;
    active: boolean;
    createdBy: ActorDTO;
    updatedBy: ActorDTO;
    createdAt: string;
    updatedAt: string;
}

export interface VisitDTO {
    id: string;
    schoolId: string;
    date: string;
    metWith: string;
    outcome: string;
    actionToTake: string;
    stage: SchoolStage;
    nextFollowUp: string;
    by: ActorDTO;
    createdAt: string;
}

export interface SchoolDetailDTO {
    school: SchoolDTO;
    visits: VisitDTO[];
    /** Orders placed by this school, each with its payment ledger. */
    orders: SchoolOrderDTO[];
}

// ---- orders and payments -------------------------------------------------------------------------------------
// When a school confirms an order we log it here and then every rupee that comes in against it: the advance, each
// follow-up payment, and the follow-up calls in between. Entries are never edited or deleted — a wrong one is VOIDED
// with a reason and stays in the history, so the ledger can always be trusted (same rule as the Accounts ledger).

export const ORDER_ENTRY_KINDS = ["advance", "payment", "followup"] as const;
export type OrderEntryKind = (typeof ORDER_ENTRY_KINDS)[number];
/** Entries that move money (a follow-up is only a note). */
export const isMoneyEntry = (k: OrderEntryKind) => k !== "followup";

const paymentMethodSchema = z.union([
    z.enum(Object.values(PaymentMethod) as [PaymentMethod, ...PaymentMethod[]]),
    z.literal(""),
]);
const money = z.number({ error: "Amount must be a number" }).positive("Amount must be more than 0").max(1_000_000_000);

const receiptFields = {
    date: isoDateSchema,
    method: paymentMethodSchema,
    reference: text(120),
    note: text(500),
};

export const createOrderSchema = z.object({
    orderDate: isoDateSchema,
    /** What was ordered, e.g. "School bags — 500 pcs". */
    title: z.string().trim().min(1, "Say what was ordered").max(160),
    quantity: z.number().int().min(0).max(10_000_000).nullable(),
    /** The total value of the order. */
    amount: money,
    /** When the full payment is expected. */
    dueDate: optionalDate,
    notes: text(1000),
    /** Advance received when the order was confirmed (optional). */
    advance: z.object({ amount: money, ...receiptFields }).optional(),
    /** When to chase the next payment (optional). */
    nextFollowUp: optionalDate.optional(),
});
export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export const updateOrderSchema = z
    .object({
        orderDate: isoDateSchema,
        title: z.string().trim().min(1, "Say what was ordered").max(160),
        quantity: z.number().int().min(0).max(10_000_000).nullable(),
        amount: money,
        dueDate: optionalDate,
        notes: text(1000),
    })
    .partial();
export type UpdateOrderInput = z.infer<typeof updateOrderSchema>;

export const createOrderEntrySchema = z
    .object({
        kind: z.enum(ORDER_ENTRY_KINDS),
        /** Money received. 0 for a follow-up note. */
        amount: z.number({ error: "Amount must be a number" }).min(0).max(1_000_000_000),
        ...receiptFields,
        /** When to chase next. */
        nextFollowUp: optionalDate,
    })
    .superRefine((e, ctx) => {
        if (isMoneyEntry(e.kind) && !(e.amount > 0)) {
            ctx.addIssue({ code: "custom", path: ["amount"], message: "Enter the amount received" });
        }
        if (!isMoneyEntry(e.kind)) {
            if (e.amount !== 0) ctx.addIssue({ code: "custom", path: ["amount"], message: "A follow-up note has no amount" });
            if (!e.note) ctx.addIssue({ code: "custom", path: ["note"], message: "Write what was said" });
        }
    });
export type CreateOrderEntryInput = z.infer<typeof createOrderEntrySchema>;

export const reasonSchema = z.object({ reason: z.string().trim().min(1, "Give a reason").max(300) });
export type ReasonInput = z.infer<typeof reasonSchema>;

export interface OrderEntryDTO {
    id: string;
    orderId: string;
    schoolId: string;
    kind: OrderEntryKind;
    amount: number;
    date: string;
    method: PaymentMethod | "";
    reference: string;
    note: string;
    nextFollowUp: string;
    by: ActorDTO;
    createdAt: string;
    void: { at: string; by: ActorDTO; reason: string } | null;
}

export type OrderPayStatus = "unpaid" | "partial" | "paid" | "cancelled";

export interface SchoolOrderDTO {
    id: string;
    schoolId: string;
    orderDate: string;
    title: string;
    quantity: number | null;
    amount: number;
    dueDate: string;
    notes: string;
    createdBy: ActorDTO;
    createdAt: string;
    cancelled: { at: string; by: ActorDTO; reason: string } | null;
    /** Money received so far (voided entries don't count). */
    paid: number;
    /** amount − paid. */
    balance: number;
    status: OrderPayStatus;
    lastPayment: { date: string; amount: number } | null;
    /** When the next payment chase is due (empty when settled, cancelled or not scheduled). */
    nextFollowUp: string;
    entries: OrderEntryDTO[];
}

/** One order on the all-schools payments screen. */
export interface OrderOverviewDTO extends Omit<SchoolOrderDTO, "entries"> {
    school: { id: string; name: string; state: SouthState; district: string; place: string };
}

// ---- district plan: which districts matter most ---------------------------------------------------------------

export const setDistrictImportantSchema = z.object({
    state: stateSchema,
    district: z.string().trim().min(1).max(80),
    important: z.boolean(),
});
export type SetDistrictImportantInput = z.infer<typeof setDistrictImportantSchema>;

export interface DistrictPlanDTO {
    state: SouthState;
    district: string;
    important: boolean;
}
