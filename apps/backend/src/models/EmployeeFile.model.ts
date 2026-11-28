// src/models/EmployeeFile.model.ts
import { Schema, model } from "mongoose";
import { EMPLOYEE_FILE_KINDS } from "@robago/shared";

// Passport photo / Aadhaar card scans. Kept in their own collection (not on the Employee
// document) so listing employees never drags megabytes of binary data along. Stored in
// MongoDB rather than on disk so they survive redeploys of the Node server.
const employeeFileSchema = new Schema(
    {
        employeeId: { type: Schema.Types.ObjectId, ref: "Employee", required: true },
        kind: { type: String, enum: EMPLOYEE_FILE_KINDS, required: true },
        contentType: { type: String, required: true },
        data: { type: Buffer, required: true },
    },
    { timestamps: true },
);

// One photo and one Aadhaar file per employee.
employeeFileSchema.index({ employeeId: 1, kind: 1 }, { unique: true });

export const EmployeeFile = model("EmployeeFile", employeeFileSchema);
