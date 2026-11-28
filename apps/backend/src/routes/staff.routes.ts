// src/routes/staff.routes.ts
import express, { Router } from "express";
import * as staffController from "../controllers/staff.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requirePermission } from "../middleware/requirePermission.js";
import { validateBody, validateQuery } from "../middleware/validate.js";
import {
    createEmployeeSchema,
    createLoanSchema,
    setLoanDeductionsSchema,
    updateLoanSchema,
    ledgerQuerySchema,
    setAdvancesSchema,
    setAttendanceSchema,
    setPaymentsSchema,
    updateEmployeeSchema,
    employeeFileKindSchema,
    Permission,
} from "@robago/shared";
import { ApiError } from "../utils/ApiError.js";

const router = Router();

// Salaries, advances and personal IDs are sensitive: admins only.
router.use(requireAuth, requirePermission(Permission.StaffManage));

router.get("/", staffController.list);
router.post("/", validateBody(createEmployeeSchema), staffController.create);

// Fixed paths must be declared before "/:id".
router.get("/ledger", validateQuery(ledgerQuerySchema), staffController.ledger);
router.put("/advances", validateBody(setAdvancesSchema), staffController.setAdvances);
router.put("/attendance", validateBody(setAttendanceSchema), staffController.setAttendance);
router.put("/payments", validateBody(setPaymentsSchema), staffController.setPayments);

// Loans given to staff, and the part recovered from each month's salary.
router.get("/loans", staffController.listLoans);
router.post("/loans", validateBody(createLoanSchema), staffController.createLoan);
router.patch("/loans/:loanId", validateBody(updateLoanSchema), staffController.updateLoan);
router.delete("/loans/:loanId", staffController.removeLoan);
router.put("/loan-deductions", validateBody(setLoanDeductionsSchema), staffController.setLoanDeductions);

// Passport photo / Aadhaar card. The browser sends the raw file bytes (no multipart, no extra
// dependency); the global JSON parser ignores these content types, so this parser gets the body.
// The limit sits just above the largest allowed file; the exact per-kind limit is enforced in the service.
const rawFile = express.raw({ type: ["image/*", "application/pdf"], limit: "3.5mb" });
router.param("kind", (_req, _res, next, kind: string) => {
    if (!employeeFileKindSchema.safeParse(kind).success) return next(ApiError.notFound("Unknown file type"));
    next();
});
router.put("/:id/files/:kind", rawFile, staffController.uploadFile);
router.get("/:id/files/:kind", staffController.getFile);
router.delete("/:id/files/:kind", staffController.removeFile);

router.patch("/:id", validateBody(updateEmployeeSchema), staffController.update);
router.delete("/:id", staffController.remove);

export default router;
