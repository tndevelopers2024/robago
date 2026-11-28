// src/api/staff.ts
import { axiosInstance } from "@/lib/axiosInstance";
import type {
    AdvanceEntry,
    AttendanceEntry,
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

export async function getEmployees(): Promise<EmployeeDTO[]> {
    const { data } = await axiosInstance.get<EmployeeDTO[]>("/staff");
    return data;
}

export async function createEmployee(input: CreateEmployeeInput): Promise<EmployeeDTO> {
    const { data } = await axiosInstance.post<EmployeeDTO>("/staff", input);
    return data;
}

export async function updateEmployee(id: string, input: UpdateEmployeeInput): Promise<EmployeeDTO> {
    const { data } = await axiosInstance.patch<EmployeeDTO>(`/staff/${id}`, input);
    return data;
}

export async function deleteEmployee(id: string): Promise<void> {
    await axiosInstance.delete(`/staff/${id}`);
}

/** Advances and attendance for one month (`YYYY-MM`). */
export async function getLedger(month: string): Promise<LedgerDTO> {
    const { data } = await axiosInstance.get<LedgerDTO>("/staff/ledger", { params: { month } });
    return data;
}

export async function setAdvances(entries: AdvanceEntry[]): Promise<void> {
    await axiosInstance.put("/staff/advances", { entries });
}

export async function setAttendance(entries: AttendanceEntry[]): Promise<void> {
    await axiosInstance.put("/staff/attendance", { entries });
}

export async function setPayments(entries: PaymentEntry[]): Promise<void> {
    await axiosInstance.put("/staff/payments", { entries });
}

// ---- passport photo & Aadhaar card -------------------------------------------------------

/** Upload (or replace) a document. The raw bytes are the request body. */
export async function uploadEmployeeFile(id: string, kind: EmployeeFileKind, file: Blob): Promise<EmployeeDTO> {
    const { data } = await axiosInstance.put<EmployeeDTO>(`/staff/${id}/files/${kind}`, file, {
        headers: { "Content-Type": file.type },
    });
    return data;
}

export async function deleteEmployeeFile(id: string, kind: EmployeeFileKind): Promise<EmployeeDTO> {
    const { data } = await axiosInstance.delete<EmployeeDTO>(`/staff/${id}/files/${kind}`);
    return data;
}

/** Fetched through axios (not an <img src>) because the endpoint needs the login token. */
export async function getEmployeeFile(id: string, kind: EmployeeFileKind): Promise<Blob> {
    const { data } = await axiosInstance.get<Blob>(`/staff/${id}/files/${kind}`, { responseType: "blob" });
    return data;
}

// ---- loans ---------------------------------------------------------------------------------

export async function getLoans(): Promise<LoansDTO> {
    const { data } = await axiosInstance.get<LoansDTO>("/staff/loans");
    return data;
}

// Each loan change returns the fresh full picture, so the screens never show a stale total.
export async function createLoan(input: CreateLoanInput): Promise<LoansDTO> {
    const { data } = await axiosInstance.post<LoansDTO>("/staff/loans", input);
    return data;
}

export async function updateLoan(id: string, input: UpdateLoanInput): Promise<LoansDTO> {
    const { data } = await axiosInstance.patch<LoansDTO>(`/staff/loans/${id}`, input);
    return data;
}

export async function deleteLoan(id: string): Promise<LoansDTO> {
    const { data } = await axiosInstance.delete<LoansDTO>(`/staff/loans/${id}`);
    return data;
}

export async function setLoanDeductions(entries: LoanDeductionEntry[]): Promise<void> {
    await axiosInstance.put("/staff/loan-deductions", { entries });
}
