// src/services/staff.service.ts
import { isValidObjectId, type HydratedDocument } from "mongoose";
import { EMPLOYEE_FILE_RULES } from "@robago/shared";
import type {
    AdvanceEntry,
    AttendanceEntry,
    AttendanceStatus,
    CreateEmployeeInput,
    CreateLoanInput,
    EmployeeDTO,
    EmployeeFileKind,
    LedgerDTO,
    LoanDeductionEntry,
    LoansDTO,
    PaymentEntry,
    UpdateEmployeeInput,
    UpdateLoanInput,
} from "@robago/shared";
import { Employee, type EmployeeDoc } from "../models/Employee.model.js";
import { Advance, Attendance, Loan, LoanDeduction, SalaryPayment } from "../models/StaffLedger.model.js";
import { Counter } from "../models/Counter.model.js";
import { EmployeeFile } from "../models/EmployeeFile.model.js";
import { ApiError } from "../utils/ApiError.js";
import { detectFileType } from "../utils/fileSignature.js";

type EmployeeRecord = HydratedDocument<EmployeeDoc>;

export function toEmployeeDTO(e: EmployeeRecord): EmployeeDTO {
    return {
        id: e.id as string,
        employeeCode: e.employeeCode ?? "",
        photoVersion: e.photoVersion,
        aadhaarFileVersion: e.aadhaarFileVersion,
        aadhaarFileType: e.aadhaarFileType,
        name: e.name,
        designation: e.designation,
        department: e.department,
        phoneStatus: e.phoneStatus,
        phone: e.phone,
        emergencyName: e.emergencyName,
        emergencyPhone: e.emergencyPhone,
        dob: e.dob,
        bloodGroup: e.bloodGroup as EmployeeDTO["bloodGroup"],
        joinedOn: e.joinedOn,
        address: e.address,
        aadhaar: e.aadhaar,
        bankAccount: e.bankAccount,
        ifsc: e.ifsc,
        upi: e.upi,
        notes: e.notes,
        monthlySalary: e.monthlySalary,
        active: e.active,
    };
}

function assertId(id: string) {
    if (!isValidObjectId(id)) throw ApiError.notFound("Employee not found");
}

// ---- employees ----------------------------------------------------------------------------

// ---- unique employee IDs ------------------------------------------------------------------

const NO_CODE = { $in: [null, ""] };

async function nextEmployeeCode(): Promise<string> {
    const counter = await Counter.findByIdAndUpdate("employeeCode", { $inc: { seq: 1 } }, { new: true, upsert: true });
    return `EMP-${String(counter.seq).padStart(3, "0")}`;
}

let backfillInFlight: Promise<void> | null = null;

/**
 * Employees that existed before IDs were introduced get one, oldest first (so EMP-001 is the
 * first person ever added). Runs lazily and is a no-op once everyone has an ID.
 */
function backfillEmployeeCodes(): Promise<void> {
    backfillInFlight ??= (async () => {
        const missing = await Employee.find({ employeeCode: NO_CODE }).sort({ _id: 1 }).select("_id");
        for (const { _id } of missing) {
            // Guarded on "still has no code" so a concurrent run can't overwrite an assigned one.
            await Employee.updateOne({ _id, employeeCode: NO_CODE }, { $set: { employeeCode: await nextEmployeeCode() } });
        }
    })().finally(() => {
        backfillInFlight = null;
    });
    return backfillInFlight;
}

/** Oldest first, so the sheet keeps the order people were added in (the S.No order). */
export async function listEmployees(): Promise<EmployeeDTO[]> {
    await backfillEmployeeCodes();
    const rows = await Employee.find().sort({ _id: 1 });
    return rows.map(toEmployeeDTO);
}

export async function createEmployee(input: CreateEmployeeInput): Promise<EmployeeDTO> {
    await backfillEmployeeCodes(); // keep legacy staff ahead of the new person in the numbering
    return toEmployeeDTO(await Employee.create({ ...input, employeeCode: await nextEmployeeCode() }));
}

export async function updateEmployee(id: string, input: UpdateEmployeeInput): Promise<EmployeeDTO> {
    assertId(id);
    const updated = await Employee.findByIdAndUpdate(id, { $set: input }, { new: true, runValidators: true });
    if (!updated) throw ApiError.notFound("Employee not found");
    return toEmployeeDTO(updated);
}

/** Deleting a person also removes their advances and attendance — they would be orphans. */
export async function deleteEmployee(id: string): Promise<void> {
    assertId(id);
    const deleted = await Employee.findByIdAndDelete(id);
    if (!deleted) throw ApiError.notFound("Employee not found");
    await Promise.all([
        Advance.deleteMany({ employeeId: id }),
        Attendance.deleteMany({ employeeId: id }),
        SalaryPayment.deleteMany({ employeeId: id }),
        EmployeeFile.deleteMany({ employeeId: id }),
        Loan.deleteMany({ employeeId: id }),
        LoanDeduction.deleteMany({ employeeId: id }),
    ]);
}

// ---- documents: passport photo & Aadhaar card ---------------------------------------------

export async function saveEmployeeFile(id: string, kind: EmployeeFileKind, body: unknown): Promise<EmployeeDTO> {
    assertId(id);
    const rules = EMPLOYEE_FILE_RULES[kind];
    if (!Buffer.isBuffer(body) || body.length === 0) throw ApiError.badRequest("No file received");
    if (body.length > rules.maxBytes) {
        throw ApiError.badRequest(`File is too large (max ${Math.round(rules.maxBytes / 1024 / 1024)} MB)`);
    }
    const contentType = detectFileType(body);
    if (!contentType || !rules.mimeTypes.includes(contentType)) {
        throw ApiError.badRequest(
            kind === "photo" ? "Photo must be a JPG, PNG or WebP image" : "Aadhaar must be an image (JPG/PNG/WebP) or a PDF",
        );
    }

    const employee = await Employee.findById(id).select("_id");
    if (!employee) throw ApiError.notFound("Employee not found");

    await EmployeeFile.findOneAndUpdate(
        { employeeId: id, kind },
        { $set: { contentType, data: body } },
        { upsert: true, new: true },
    );
    const version = Date.now();
    const set = kind === "photo" ? { photoVersion: version } : { aadhaarFileVersion: version, aadhaarFileType: contentType };
    const updated = await Employee.findByIdAndUpdate(id, { $set: set }, { new: true });
    return toEmployeeDTO(updated!);
}

export async function getEmployeeFile(id: string, kind: EmployeeFileKind): Promise<{ contentType: string; data: Buffer }> {
    assertId(id);
    const file = await EmployeeFile.findOne({ employeeId: id, kind });
    if (!file) throw ApiError.notFound("File not found");
    return { contentType: file.contentType, data: file.data };
}

export async function deleteEmployeeFile(id: string, kind: EmployeeFileKind): Promise<EmployeeDTO> {
    assertId(id);
    await EmployeeFile.deleteOne({ employeeId: id, kind });
    const set = kind === "photo" ? { photoVersion: 0 } : { aadhaarFileVersion: 0, aadhaarFileType: "" };
    const updated = await Employee.findByIdAndUpdate(id, { $set: set }, { new: true });
    if (!updated) throw ApiError.notFound("Employee not found");
    return toEmployeeDTO(updated);
}

// ---- ledger (advances + attendance) ------------------------------------------------------

/** Dates are `YYYY-MM-DD` strings, so a plain string range is a correct month filter. */
export async function getLedger(month: string): Promise<LedgerDTO> {
    const from = `${month}-01`;
    const to = `${month}-31`;
    const [advances, attendance, payments] = await Promise.all([
        Advance.find({ weekStart: { $gte: from, $lte: to } }).lean(),
        Attendance.find({ date: { $gte: from, $lte: to } }).lean(),
        SalaryPayment.find({ month }).lean(),
    ]);
    return {
        month,
        advances: advances.map((a) => ({
            employeeId: String(a.employeeId),
            weekStart: a.weekStart,
            amount: a.amount,
        })),
        attendance: attendance.map((a) => ({
            employeeId: String(a.employeeId),
            date: a.date,
            status: a.status as AttendanceStatus,
        })),
        payments: payments.map((p) => ({
            employeeId: String(p.employeeId),
            month: p.month,
            amount: p.amount,
            paidAt: p.paidAt.toISOString(),
        })),
    };
}

async function assertEmployeesExist(ids: string[]) {
    const unique = [...new Set(ids)];
    const found = await Employee.countDocuments({ _id: { $in: unique } });
    if (found !== unique.length) {
        throw ApiError.badRequest("One or more employees no longer exist", {
            entries: "Unknown employee — refresh the page and try again",
        });
    }
}

export async function setAdvances(entries: AdvanceEntry[]): Promise<void> {
    await assertEmployeesExist(entries.map((e) => e.employeeId));
    await Advance.bulkWrite(
        entries.map((e) =>
            e.amount === null || e.amount === 0
                ? { deleteOne: { filter: { employeeId: e.employeeId, weekStart: e.weekStart } } }
                : {
                      updateOne: {
                          filter: { employeeId: e.employeeId, weekStart: e.weekStart },
                          update: { $set: { amount: e.amount } },
                          upsert: true,
                      },
                  },
        ),
    );
}

export async function setAttendance(entries: AttendanceEntry[]): Promise<void> {
    await assertEmployeesExist(entries.map((e) => e.employeeId));
    await Attendance.bulkWrite(
        entries.map((e) =>
            e.status === null
                ? { deleteOne: { filter: { employeeId: e.employeeId, date: e.date } } }
                : {
                      updateOne: {
                          filter: { employeeId: e.employeeId, date: e.date },
                          update: { $set: { status: e.status } },
                          upsert: true,
                      },
                  },
        ),
    );
}

/** Mark a month's salary paid (keeping the amount and first paid date) or undo it. */
export async function setPayments(entries: PaymentEntry[]): Promise<void> {
    await assertEmployeesExist(entries.map((e) => e.employeeId));
    await SalaryPayment.bulkWrite(
        entries.map((e) =>
            e.paid
                ? {
                      updateOne: {
                          filter: { employeeId: e.employeeId, month: e.month },
                          update: { $set: { amount: e.amount as number }, $setOnInsert: { paidAt: new Date() } },
                          upsert: true,
                      },
                  }
                : { deleteOne: { filter: { employeeId: e.employeeId, month: e.month } } },
        ),
    );
}

// ---- loans & monthly loan deductions -------------------------------------------------------

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export async function getLoans(): Promise<LoansDTO> {
    const [loans, deductions] = await Promise.all([
        Loan.find().sort({ date: 1, _id: 1 }).lean(),
        LoanDeduction.find().sort({ month: 1 }).lean(),
    ]);
    return {
        loans: loans.map((l) => ({
            id: String(l._id),
            employeeId: String(l.employeeId),
            date: l.date,
            amount: l.amount,
            note: l.note ?? "",
        })),
        deductions: deductions.map((d) => ({
            employeeId: String(d.employeeId),
            month: d.month,
            amount: d.amount,
            note: d.note ?? "",
        })),
    };
}

/** Total lent to one employee. */
async function loanGiven(employeeId: string): Promise<number> {
    const rows = await Loan.find({ employeeId }).select("amount").lean();
    return rows.reduce((sum, l) => sum + l.amount, 0);
}

/** What has been recovered from one employee so far, optionally leaving one month out. */
async function loanRecovered(employeeId: string, exceptMonth?: string): Promise<number> {
    const rows = await LoanDeduction.find({ employeeId, ...(exceptMonth ? { month: { $ne: exceptMonth } } : {}) })
        .select("amount")
        .lean();
    return rows.reduce((sum, d) => sum + d.amount, 0);
}

export async function createLoan(input: CreateLoanInput): Promise<void> {
    await assertEmployeesExist([input.employeeId]);
    await Loan.create({ ...input, note: input.note ?? "" });
}

function assertLoanId(id: string) {
    if (!isValidObjectId(id)) throw ApiError.notFound("Loan not found");
}

/** A change must never leave an employee having repaid more than they were lent. */
async function assertStillCovers(employeeId: string, newGiven: number) {
    const recovered = await loanRecovered(employeeId);
    if (newGiven < recovered) {
        throw ApiError.badRequest(
            `${inr(recovered)} has already been deducted from salary, so the loans can't total less than that. Remove or lower the monthly deductions first.`,
        );
    }
}

export async function updateLoan(id: string, input: UpdateLoanInput): Promise<void> {
    assertLoanId(id);
    const loan = await Loan.findById(id);
    if (!loan) throw ApiError.notFound("Loan not found");
    if (input.amount !== undefined && input.amount !== loan.amount) {
        const given = await loanGiven(String(loan.employeeId));
        await assertStillCovers(String(loan.employeeId), given - loan.amount + input.amount);
    }
    await Loan.updateOne({ _id: id }, { $set: input });
}

export async function deleteLoan(id: string): Promise<void> {
    assertLoanId(id);
    const loan = await Loan.findById(id);
    if (!loan) throw ApiError.notFound("Loan not found");
    const given = await loanGiven(String(loan.employeeId));
    await assertStillCovers(String(loan.employeeId), given - loan.amount);
    await Loan.deleteOne({ _id: id });
}

/**
 * Set (or clear) how much loan is recovered from each month's salary. Every entry is checked
 * before anything is written: a month's deduction can't exceed what is still pending.
 */
export async function setLoanDeductions(entries: LoanDeductionEntry[]): Promise<void> {
    await assertEmployeesExist(entries.map((e) => e.employeeId));

    // Last entry wins if the same cell appears twice in one batch.
    const latest = new Map<string, LoanDeductionEntry>();
    for (const e of entries) latest.set(`${e.employeeId}|${e.month}`, e);

    const given = new Map<string, number>();
    const recovered = new Map<string, number>(); // by employee, over all months
    const existing = new Map<string, { amount: number; note: string }>();
    for (const employeeId of new Set(entries.map((e) => e.employeeId))) {
        given.set(employeeId, await loanGiven(employeeId));
        const rows = await LoanDeduction.find({ employeeId }).lean();
        recovered.set(employeeId, rows.reduce((sum, d) => sum + d.amount, 0));
        for (const d of rows) existing.set(`${employeeId}|${d.month}`, { amount: d.amount, note: d.note ?? "" });
    }

    const writes = [];
    for (const [key, e] of latest) {
        const amount = e.amount ?? 0;
        const before = existing.get(key);
        const pendingBefore = (given.get(e.employeeId) ?? 0) - (recovered.get(e.employeeId) ?? 0);
        // What may be deducted this month = what is pending, plus whatever this month already had.
        const allowed = pendingBefore + (before?.amount ?? 0);
        if (amount > allowed + 0.0001) {
            throw ApiError.badRequest(
                allowed > 0
                    ? `Loan deduction ${inr(amount)} is more than the pending loan of ${inr(allowed)}.`
                    : "There is no pending loan to deduct from.",
            );
        }
        recovered.set(e.employeeId, (recovered.get(e.employeeId) ?? 0) - (before?.amount ?? 0) + amount);
        const filter = { employeeId: e.employeeId, month: e.month };
        writes.push(
            amount === 0
                ? { deleteOne: { filter } }
                : {
                      updateOne: {
                          filter,
                          update: { $set: { amount, note: e.note ?? before?.note ?? "" } },
                          upsert: true,
                      },
                  },
        );
    }
    await LoanDeduction.bulkWrite(writes);
}
