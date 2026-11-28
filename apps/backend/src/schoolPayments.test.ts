// src/schoolPayments.test.ts — school orders & payments: the money maths and the request rules, without a database.
import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import {
    createOrderEntrySchema,
    createOrderSchema,
    createSchoolSchema,
    DISTRICTS_BY_STATE,
    findDistrict,
    nearbyDistricts,
    SOUTH_STATES,
    stateOfDistrict,
} from "@robago/shared";
import { summarizeOrder, type EntryLike } from "./services/crmOrders.service.js";

beforeAll(() => {
    process.env.MONGO_URI = "mongodb://localhost:27017/test";
    process.env.JWT_ACCESS_SECRET = "test-access-secret-1234567890";
    process.env.JWT_REFRESH_SECRET = "test-refresh-secret-1234567890";
    process.env.CORS_ORIGIN = "http://localhost:5173";
});

const e = (kind: string, amount: number, date: string, extra: Partial<EntryLike> = {}): EntryLike => ({
    kind,
    amount,
    date,
    createdAt: `${date}T10:00:00Z`,
    nextFollowUp: "",
    void: null,
    ...extra,
});
const order = (amount: number, nextFollowUp = "", cancelled: unknown = null) => ({ amount, nextFollowUp, cancelled });

describe("order balance, status and follow-up", () => {
    it("an order with nothing received is unpaid and the whole amount is pending", () => {
        expect(summarizeOrder(order(100000), [])).toMatchObject({ paid: 0, balance: 100000, status: "unpaid", lastPayment: null });
    });

    it("adds the advance and later payments, and is partial until the balance reaches zero", () => {
        const entries = [e("advance", 25000, "2026-11-10"), e("payment", 30000, "2026-11-26")];
        expect(summarizeOrder(order(100000), entries)).toMatchObject({ paid: 55000, balance: 45000, status: "partial" });
        const done = [...entries, e("payment", 45000, "2026-12-20")];
        expect(summarizeOrder(order(100000), done)).toMatchObject({ paid: 100000, balance: 0, status: "paid" });
    });

    it("a voided entry stays in the history but is not counted", () => {
        const entries = [e("advance", 25000, "2026-11-10"), e("payment", 30000, "2026-11-26", { void: { reason: "bounced" } })];
        const s = summarizeOrder(order(100000), entries);
        expect(s.paid).toBe(25000);
        expect(s.lastPayment).toEqual({ date: "2026-11-10", amount: 25000 });
    });

    it("a follow-up note moves no money", () => {
        const s = summarizeOrder(order(50000), [e("followup", 0, "2026-11-20", { nextFollowUp: "2026-11-30" })]);
        expect(s.paid).toBe(0);
        expect(s.status).toBe("unpaid");
    });

    it("the most recent entry decides the next follow-up; before any entry, the order's own date is used", () => {
        expect(summarizeOrder(order(100, "2026-12-01"), []).nextFollowUp).toBe("2026-12-01");
        const entries = [
            e("advance", 10, "2026-11-10", { nextFollowUp: "2026-11-25" }),
            e("followup", 0, "2026-11-28", { nextFollowUp: "2026-12-05" }),
        ];
        expect(summarizeOrder(order(100), entries).nextFollowUp).toBe("2026-12-05");
    });

    it("a voided newest entry no longer decides the follow-up", () => {
        const entries = [
            e("advance", 10, "2026-11-10", { nextFollowUp: "2026-11-25" }),
            e("followup", 0, "2026-11-28", { nextFollowUp: "2026-12-05", void: { reason: "typo" } }),
        ];
        expect(summarizeOrder(order(100), entries).nextFollowUp).toBe("2026-11-25");
    });

    it("nothing to chase once paid in full or cancelled", () => {
        expect(summarizeOrder(order(100, "2026-12-01"), [e("payment", 100, "2026-11-10")]).nextFollowUp).toBe("");
        const cancelled = summarizeOrder(order(100, "2026-12-01", { reason: "x" }), []);
        expect(cancelled).toMatchObject({ status: "cancelled", nextFollowUp: "", balance: 0 });
    });

    it("rupees and paise add up without floating-point drift", () => {
        const entries = [e("payment", 0.1, "2026-11-01"), e("payment", 0.2, "2026-11-02")];
        expect(summarizeOrder(order(0.3), entries)).toMatchObject({ paid: 0.3, balance: 0, status: "paid" });
    });
});

describe("order & payment requests", () => {
    const base = { orderDate: "2026-11-10", title: "Bags", quantity: 500, amount: 100000, dueDate: "", notes: "" };

    it("an order needs a title and a positive value", () => {
        expect(createOrderSchema.safeParse(base).success).toBe(true);
        expect(createOrderSchema.safeParse({ ...base, title: " " }).success).toBe(false);
        expect(createOrderSchema.safeParse({ ...base, amount: 0 }).success).toBe(false);
    });

    it("a payment needs an amount; a follow-up needs a note and no amount", () => {
        const common = { date: "2026-11-26", method: "", reference: "", note: "", nextFollowUp: "" };
        expect(createOrderEntrySchema.safeParse({ ...common, kind: "payment", amount: 0 }).success).toBe(false);
        expect(createOrderEntrySchema.safeParse({ ...common, kind: "payment", amount: 500 }).success).toBe(true);
        expect(createOrderEntrySchema.safeParse({ ...common, kind: "followup", amount: 0, note: "" }).success).toBe(false);
        expect(createOrderEntrySchema.safeParse({ ...common, kind: "followup", amount: 0, note: "Called" }).success).toBe(true);
        expect(createOrderEntrySchema.safeParse({ ...common, kind: "followup", amount: 5, note: "Called" }).success).toBe(false);
    });

    it("locks the payment routes to signed-in admins", async () => {
        const { createApp } = await import("./app.js");
        const { signAccessToken } = await import("./utils/jwt.js");
        const app = createApp();
        const manager = signAccessToken({ sub: "u1", phoneNumber: "9500088697", role: "manager" });
        for (const [method, path] of [
            ["get", "/api/v1/crm/payments"],
            ["post", "/api/v1/crm/schools/507f1f77bcf86cd799439011/orders"],
            ["post", "/api/v1/crm/orders/507f1f77bcf86cd799439011/entries"],
            ["post", "/api/v1/crm/order-entries/507f1f77bcf86cd799439011/void"],
            ["put", "/api/v1/crm/districts/important"],
        ] as const) {
            expect((await request(app)[method](path)).status, path).toBe(401);
            expect((await request(app)[method](path).set("Authorization", `Bearer ${manager}`)).status, path).toBe(403);
        }
    });
});

describe("South India states and districts", () => {
    it("covers the five states, Tamil Nadu first, with the right number of districts", () => {
        expect(SOUTH_STATES[0]).toBe("Tamil Nadu");
        const counts = Object.fromEntries(SOUTH_STATES.map((s) => [s, Object.keys(DISTRICTS_BY_STATE[s]).length]));
        expect(counts).toEqual({ "Tamil Nadu": 38, Kerala: 14, Karnataka: 31, "Andhra Pradesh": 26, Telangana: 33 });
    });

    it("no district name belongs to two states, and every one has a sensible map position", () => {
        const seen = new Set<string>();
        for (const state of SOUTH_STATES) {
            for (const [name, at] of Object.entries(DISTRICTS_BY_STATE[state])) {
                expect(seen.has(name.toLowerCase()), `${name} listed twice`).toBe(false);
                seen.add(name.toLowerCase());
                // The whole of South India sits roughly between 8–20°N and 74–85°E.
                expect(at.lat).toBeGreaterThan(8);
                expect(at.lat).toBeLessThan(20);
                expect(at.lng).toBeGreaterThan(74);
                expect(at.lng).toBeLessThan(85);
            }
        }
        expect(seen.size).toBe(38 + 14 + 31 + 26 + 33);
    });

    it("finds a district's state whatever the capitalisation", () => {
        expect(stateOfDistrict("MYSURU")).toBe("Karnataka");
        expect(stateOfDistrict("salem")).toBe("Tamil Nadu");
        expect(findDistrict("hyderabad")?.state).toBe("Telangana");
        expect(stateOfDistrict("Atlantis")).toBeNull();
    });

    it("nearby districts can cross a state border", () => {
        const near = nearbyDistricts("Krishnagiri", 6, 150).map((d) => d.name);
        expect(near).toContain("Kolar");
    });

    it("a new school defaults to Tamil Nadu but accepts another southern state", () => {
        const school = { name: "A", district: "Salem", place: "", board: "cbse", studentCount: null, studentNote: "", correspondent: "", phone: "", reference: "", notes: "" };
        expect(createSchoolSchema.parse(school).state).toBeUndefined(); // the server fills in Tamil Nadu
        expect(createSchoolSchema.safeParse({ ...school, state: "Kerala" }).success).toBe(true);
        expect(createSchoolSchema.safeParse({ ...school, state: "Goa" }).success).toBe(false);
    });
});
