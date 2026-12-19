// src/models/School.model.ts — schools we visit (or could visit), and the append-only log of visits to them.
import { Schema, model } from "mongoose";
import { DEFAULT_STATE, ORDER_ENTRY_KINDS, PaymentMethod, SchoolBoard, SchoolSource, SchoolStage, SOUTH_STATES } from "@robago/shared";

/** Who did something. A snapshot — it must stay readable even if the user is later renamed or removed. */
const actorSchema = new Schema({ id: String, name: String, phone: String }, { _id: false });

const schoolSchema = new Schema(
    {
        name: { type: String, required: true, trim: true },
        // Tamil Nadu unless set. Schools saved before states existed have no value and read back as the default.
        state: { type: String, enum: SOUTH_STATES, default: DEFAULT_STATE },
        district: { type: String, required: true, trim: true },
        place: { type: String, default: "", trim: true }, // town / area inside the district
        // lower-cased name + district + place: stops the same school being added twice
        key: { type: String, required: true },
        board: { type: String, enum: Object.values(SchoolBoard), default: SchoolBoard.Other },
        studentCount: { type: Number, default: null },
        studentNote: { type: String, default: "" },
        lat: { type: Number, default: null }, // exact map pin; null = placed by town
        lng: { type: Number, default: null },
        stage: { type: String, enum: Object.values(SchoolStage), default: SchoolStage.Prospect },
        status: { type: String, default: "" }, // outcome of the latest visit
        actionToTake: { type: String, default: "" }, // next action from the latest visit (or school-level for prospects)
        correspondent: { type: String, default: "" },
        title: { type: String, default: "" },
        email: { type: String, default: "" },
        contact2Name: { type: String, default: "" },
        contact2Title: { type: String, default: "" },
        contact2Email: { type: String, default: "" },
        metWith: { type: String, default: "" },
        phone: { type: String, default: "" },
        phone2: { type: String, default: "" },
        phone3: { type: String, default: "" },
        reference: { type: String, default: "" },
        notes: { type: String, default: "" },
        address: { type: String, default: "" },
        source: { type: String, enum: Object.values(SchoolSource), default: SchoolSource.Manual },
        firstVisitDate: { type: String, default: "" },
        lastVisitDate: { type: String, default: "" },
        nextFollowUp: { type: String, default: "" },
        visitCount: { type: Number, default: 0 },
        active: { type: Boolean, default: true },
        createdBy: { type: actorSchema, required: true },
        updatedBy: { type: actorSchema, required: true },
    },
    { timestamps: true },
);
schoolSchema.index({ key: 1 }, { unique: true });
schoolSchema.index({ district: 1, stage: 1 });

// Every meeting, newest first. Never edited in place — the school's current status is worked out from the latest one.
const visitSchema = new Schema(
    {
        schoolId: { type: Schema.Types.ObjectId, ref: "School", required: true },
        date: { type: String, required: true }, // YYYY-MM-DD
        metWith: { type: String, default: "" },
        outcome: { type: String, default: "" },
        actionToTake: { type: String, default: "" },
        stage: { type: String, enum: Object.values(SchoolStage), required: true },
        nextFollowUp: { type: String, default: "" },
        by: { type: actorSchema, required: true },
    },
    { timestamps: true },
);
visitSchema.index({ schoolId: 1, date: -1, createdAt: -1 });

export const School = model("School", schoolSchema);
export const SchoolVisit = model("SchoolVisit", visitSchema);

// ---- orders & payments ---------------------------------------------------------------------------------------

// An order a school confirmed. The money side (paid / balance / status) is never stored here — it is always added up
// from the ledger entries, so it cannot drift out of step with them.
const orderSchema = new Schema(
    {
        schoolId: { type: Schema.Types.ObjectId, ref: "School", required: true, index: true },
        orderDate: { type: String, required: true }, // YYYY-MM-DD
        title: { type: String, required: true, trim: true },
        quantity: { type: Number, default: null },
        amount: { type: Number, required: true, min: 0 }, // total value of the order
        dueDate: { type: String, default: "" },
        notes: { type: String, default: "" },
        // First follow-up date, used until a ledger entry sets a newer one.
        nextFollowUp: { type: String, default: "" },
        createdBy: { type: actorSchema, required: true },
        cancelled: {
            type: new Schema({ at: Date, by: actorSchema, reason: String }, { _id: false }),
            default: null,
        },
    },
    { timestamps: true },
);

// Every rupee received, and every follow-up call, against an order. Append-only: a wrong entry is voided with a reason
// (it stays visible, struck through) — never edited or deleted.
const orderEntrySchema = new Schema(
    {
        orderId: { type: Schema.Types.ObjectId, ref: "SchoolOrder", required: true, index: true },
        schoolId: { type: Schema.Types.ObjectId, ref: "School", required: true, index: true },
        kind: { type: String, enum: ORDER_ENTRY_KINDS, required: true },
        amount: { type: Number, required: true, min: 0 }, // 0 for a follow-up note
        date: { type: String, required: true },
        method: { type: String, enum: [...Object.values(PaymentMethod), ""], default: "" },
        reference: { type: String, default: "" },
        note: { type: String, default: "" },
        nextFollowUp: { type: String, default: "" },
        by: { type: actorSchema, required: true },
        void: {
            type: new Schema({ at: Date, by: actorSchema, reason: String }, { _id: false }),
            default: null,
        },
    },
    { timestamps: true },
);
orderEntrySchema.index({ orderId: 1, date: -1, createdAt: -1 });

// Districts the team has marked as important to cover (a star in the district list).
const districtPlanSchema = new Schema(
    {
        state: { type: String, enum: SOUTH_STATES, required: true },
        district: { type: String, required: true },
        important: { type: Boolean, default: true },
    },
    { timestamps: true },
);
districtPlanSchema.index({ state: 1, district: 1 }, { unique: true });

export const SchoolOrder = model("SchoolOrder", orderSchema);
export const OrderEntry = model("OrderEntry", orderEntrySchema);
export const DistrictPlan = model("DistrictPlan", districtPlanSchema);
