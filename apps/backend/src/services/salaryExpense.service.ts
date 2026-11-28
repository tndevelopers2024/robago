// src/services/salaryExpense.service.ts
// Staff salaries as a company expense. Nobody types this in: it is worked out from the Staff data, so it
// can never fall out of step with the salary sheet.
//
// For each month, every employee on the payroll that month contributes
//     monthly salary − leave deduction          (leave = absent/leave days, plus half days at 0.5)
// using the same "salary ÷ 30 per day" rule as the Staff screens (shared in @robago/shared).
//
// Deliberately NOT counted:
//   • advances — they are only part of the salary paid early, not extra cost;
//   • loan recovery — it repays money lent earlier, it is not a saving on salary;
//   • loans given — lending is not spending.
import { leaveCut, LOSS_OF_PAY_WEIGHT, type AttendanceStatus } from "@robago/shared";
import { Employee } from "../models/Employee.model.js";
import { Advance, Attendance, SalaryPayment } from "../models/StaffLedger.model.js";

export interface MonthSalary {
    month: string;
    /** What the salaries cost the company this month (gross − leave deductions). */
    total: number;
    gross: number;
    leaveCut: number;
    /** How many employees are counted. */
    staff: number;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function currentMonth(now = new Date()): string {
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
}

/** Last calendar day of a `YYYY-MM` month, as `YYYY-MM-DD`. */
export function lastDayOf(month: string): string {
    const [y, m] = month.split("-").map(Number) as [number, number];
    return `${month}-${pad(new Date(Date.UTC(y, m, 0)).getUTCDate())}`;
}

function monthsBetween(from: string, to: string): string[] {
    const out: string[] = [];
    let [y, m] = from.split("-").map(Number) as [number, number];
    const [ty, tm] = to.split("-").map(Number) as [number, number];
    while (y < ty || (y === ty && m <= tm)) {
        out.push(`${y}-${pad(m)}`);
        if (++m > 12) {
            m = 1;
            y++;
        }
    }
    return out;
}

export interface PayrollPerson {
    _id: unknown;
    monthlySalary: number;
    joinedOn?: string | null;
    active: boolean;
}

/**
 * One month's salary cost. `leave` is weighted leave days per `employeeId|month`; `hasRecord` says which
 * employee-months have any attendance, advance or payment on file.
 */
export function computeMonthSalary(
    month: string,
    people: PayrollPerson[],
    leave: Map<string, number>,
    hasRecord: Set<string>,
): MonthSalary {
    const row: MonthSalary = { month, total: 0, gross: 0, leaveCut: 0, staff: 0 };
    for (const e of people) {
        const key = `${String(e._id)}|${month}`;
        // Not yet hired that month → not counted.
        if (e.joinedOn && e.joinedOn.slice(0, 7) > month) continue;
        // Someone marked inactive still counts for the months they actually worked (they have records).
        if (!e.active && !hasRecord.has(key)) continue;
        row.gross += e.monthlySalary;
        row.leaveCut += leaveCut(e.monthlySalary, leave.get(key) ?? 0);
        row.staff += 1;
    }
    row.total = row.gross - row.leaveCut;
    return row;
}

/**
 * Salary cost per month from `from` to `to` (both `YYYY-MM`). Months that haven't started yet are left out — a
 * salary isn't an expense until its month has begun. The current month counts in full, and shrinks a little
 * as leave is marked.
 */
export async function salaryByMonth(from: string, to: string): Promise<Map<string, MonthSalary>> {
    const result = new Map<string, MonthSalary>();
    const last = to < currentMonth() ? to : currentMonth();
    if (from > last) return result;
    const months = monthsBetween(from, last);
    const dateFrom = `${from}-01`;
    const dateTo = `${last}-31`;

    const [employees, attendance, payments, advances] = await Promise.all([
        Employee.find().select("monthlySalary joinedOn active").lean(),
        Attendance.aggregate<{ _id: { e: unknown; m: string; s: AttendanceStatus }; n: number }>([
            { $match: { date: { $gte: dateFrom, $lte: dateTo } } },
            { $group: { _id: { e: "$employeeId", m: { $substrBytes: ["$date", 0, 7] }, s: "$status" }, n: { $sum: 1 } } },
        ]),
        SalaryPayment.find({ month: { $gte: from, $lte: last } }).select("employeeId month").lean(),
        Advance.find({ weekStart: { $gte: dateFrom, $lte: dateTo } }).select("employeeId weekStart").lean(),
    ]);

    // Leave days per employee-month, and which employee-months have any record at all.
    const leave = new Map<string, number>();
    const hasRecord = new Set<string>();
    for (const r of attendance) {
        const key = `${String(r._id.e)}|${r._id.m}`;
        hasRecord.add(key);
        leave.set(key, (leave.get(key) ?? 0) + (LOSS_OF_PAY_WEIGHT[r._id.s] ?? 0) * r.n);
    }
    for (const p of payments) hasRecord.add(`${String(p.employeeId)}|${p.month}`);
    for (const a of advances) hasRecord.add(`${String(a.employeeId)}|${a.weekStart.slice(0, 7)}`);

    for (const month of months) {
        result.set(month, computeMonthSalary(month, employees, leave, hasRecord));
    }
    return result;
}
