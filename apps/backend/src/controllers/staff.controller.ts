// src/controllers/staff.controller.ts
import type { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import * as staffService from "../services/staff.service.js";
import type {
    CreateEmployeeInput,
    CreateLoanInput,
    EmployeeFileKind,
    LedgerQuery,
    SetAdvancesInput,
    SetAttendanceInput,
    SetLoanDeductionsInput,
    UpdateLoanInput,
    SetPaymentsInput,
    UpdateEmployeeInput,
} from "@robago/shared";

export const list = asyncHandler(async (_req: Request, res: Response) => {
    res.status(200).json(await staffService.listEmployees());
});

export const create = asyncHandler(async (req: Request, res: Response) => {
    res.status(201).json(await staffService.createEmployee(req.body as CreateEmployeeInput));
});

export const update = asyncHandler(async (req: Request, res: Response) => {
    res.status(200).json(await staffService.updateEmployee(req.params.id as string, req.body as UpdateEmployeeInput));
});

export const remove = asyncHandler(async (req: Request, res: Response) => {
    await staffService.deleteEmployee(req.params.id as string);
    res.status(204).send();
});

export const uploadFile = asyncHandler(async (req: Request, res: Response) => {
    const kind = req.params.kind as EmployeeFileKind;
    res.status(200).json(await staffService.saveEmployeeFile(req.params.id as string, kind, req.body));
});

export const getFile = asyncHandler(async (req: Request, res: Response) => {
    const file = await staffService.getEmployeeFile(req.params.id as string, req.params.kind as EmployeeFileKind);
    res.set({
        "Content-Type": file.contentType,
        "Content-Length": String(file.data.length),
        "Content-Disposition": "inline",
        // Private personal documents: never let a shared cache keep them, never let a browser guess a type.
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
    });
    res.status(200).send(file.data);
});

export const removeFile = asyncHandler(async (req: Request, res: Response) => {
    res.status(200).json(await staffService.deleteEmployeeFile(req.params.id as string, req.params.kind as EmployeeFileKind));
});

export const ledger = asyncHandler(async (req: Request, res: Response) => {
    const { month } = (req as Request & { validatedQuery: LedgerQuery }).validatedQuery;
    res.status(200).json(await staffService.getLedger(month));
});

export const setAdvances = asyncHandler(async (req: Request, res: Response) => {
    await staffService.setAdvances((req.body as SetAdvancesInput).entries);
    res.status(204).send();
});

export const setAttendance = asyncHandler(async (req: Request, res: Response) => {
    await staffService.setAttendance((req.body as SetAttendanceInput).entries);
    res.status(204).send();
});

export const setPayments = asyncHandler(async (req: Request, res: Response) => {
    await staffService.setPayments((req.body as SetPaymentsInput).entries);
    res.status(204).send();
});

export const listLoans = asyncHandler(async (_req: Request, res: Response) => {
    res.status(200).json(await staffService.getLoans());
});

export const createLoan = asyncHandler(async (req: Request, res: Response) => {
    await staffService.createLoan(req.body as CreateLoanInput);
    res.status(201).json(await staffService.getLoans());
});

export const updateLoan = asyncHandler(async (req: Request, res: Response) => {
    await staffService.updateLoan(req.params.loanId as string, req.body as UpdateLoanInput);
    res.status(200).json(await staffService.getLoans());
});

export const removeLoan = asyncHandler(async (req: Request, res: Response) => {
    await staffService.deleteLoan(req.params.loanId as string);
    res.status(200).json(await staffService.getLoans());
});

export const setLoanDeductions = asyncHandler(async (req: Request, res: Response) => {
    await staffService.setLoanDeductions((req.body as SetLoanDeductionsInput).entries);
    res.status(204).send();
});
