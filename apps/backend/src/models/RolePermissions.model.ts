// What managers are allowed to do, as chosen by a super admin. No document yet = the built-in defaults.
import { Schema, model } from "mongoose";

const schema = new Schema(
    {
        role: { type: String, required: true, unique: true },
        permissions: { type: [String], default: [] },
    },
    { timestamps: true },
);

export const RolePermissions = model("RolePermissions", schema);
