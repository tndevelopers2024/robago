// src/payroll.ts
// The pay rules, in one place so the Staff screens and the Expenses totals can never disagree.
import type { AttendanceStatus } from "./enums.js";

/** Salary is split over 30 days to price one day of leave, whatever the month's length. */
export const PAY_DAYS_PER_MONTH = 30;

/** How much of a day's pay is lost for each attendance mark. */
export const LOSS_OF_PAY_WEIGHT: Record<AttendanceStatus, number> = {
    P: 0,
    H: 0.5,
    A: 1,
    L: 1,
};

/** Money cut from a month's salary for `leaveDays` days of leave, rounded to the rupee. */
export const leaveCut = (monthlySalary: number, leaveDays: number): number =>
    Math.round((monthlySalary / PAY_DAYS_PER_MONTH) * leaveDays);
