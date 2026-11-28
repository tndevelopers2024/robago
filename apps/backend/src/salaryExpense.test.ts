// src/salaryExpense.test.ts — the salary-as-expense rules, without a database.
import { describe, expect, it } from "vitest";
import { computeMonthSalary, lastDayOf, type PayrollPerson } from "./services/salaryExpense.service.js";

const person = (id: string, monthlySalary: number, extra: Partial<PayrollPerson> = {}): PayrollPerson => ({
    _id: id,
    monthlySalary,
    joinedOn: "",
    active: true,
    ...extra,
});

describe("salary as an expense", () => {
    it("a month costs the full salary of everyone on the payroll when nobody took leave", () => {
        const r = computeMonthSalary("2026-11", [person("a", 26000), person("b", 14000)], new Map(), new Set());
        expect(r).toMatchObject({ gross: 40000, leaveCut: 0, total: 40000, staff: 2 });
    });

    it("subtracts leave at salary ÷ 30 per day, rounded to the rupee (same rule as the salary sheet)", () => {
        // 26000 / 30 = 866.67 a day; 2.5 days of leave → 2166.67 → 2167
        const leave = new Map([["a|2026-11", 2.5]]);
        const r = computeMonthSalary("2026-11", [person("a", 26000)], leave, new Set(["a|2026-11"]));
        expect(r.leaveCut).toBe(2167);
        expect(r.total).toBe(26000 - 2167);
    });

    it("leaves out someone who was not yet hired that month", () => {
        const r = computeMonthSalary("2026-11", [person("a", 10000), person("b", 10000, { joinedOn: "2026-12-01" })], new Map(), new Set());
        expect(r.staff).toBe(1);
        expect(r.total).toBe(10000);
    });

    it("counts someone hired part-way through the month, at full salary", () => {
        const r = computeMonthSalary("2026-11", [person("a", 10000, { joinedOn: "2026-11-20" })], new Map(), new Set());
        expect(r.total).toBe(10000);
    });

    it("an inactive employee only counts for months they have records in", () => {
        const left = person("x", 12000, { active: false });
        expect(computeMonthSalary("2026-11", [left], new Map(), new Set()).total).toBe(0);
        expect(computeMonthSalary("2026-10", [left], new Map(), new Set(["x|2026-10"])).total).toBe(12000);
    });

    it("finds the last day of any month, including February in a leap year", () => {
        expect(lastDayOf("2026-11")).toBe("2026-11-30");
        expect(lastDayOf("2026-12")).toBe("2026-12-31");
        expect(lastDayOf("2028-02")).toBe("2028-02-29");
        expect(lastDayOf("2027-02")).toBe("2027-02-28");
    });
});
