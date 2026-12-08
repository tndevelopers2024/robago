import mongoose from "mongoose";
import { cleanManagerPermissions, Permission, ROLE_PERMISSIONS, UserRole } from "@robago/shared";
import { RolePermissions } from "../models/RolePermissions.model.js";

/** Last answer from the database, used only while the connection is down, so a removed permission stays removed. */
let lastKnown: Permission[] | null = null;

export async function permissionsFor(role: string | undefined): Promise<readonly Permission[]> {
    if (role !== UserRole.Manager) return ROLE_PERMISSIONS[role as UserRole] ?? [];
    if (mongoose.connection.readyState !== 1) return lastKnown ?? ROLE_PERMISSIONS[role];
    const saved = await RolePermissions.findOne({ role }).lean();
    lastKnown = saved ? cleanManagerPermissions(saved.permissions) : [...ROLE_PERMISSIONS[role]];
    return lastKnown;
}

export async function userCan(role: string | undefined, permission: Permission): Promise<boolean> {
    return (await permissionsFor(role)).includes(permission);
}

export async function setManagerPermissions(chosen: string[]): Promise<Permission[]> {
    const permissions = cleanManagerPermissions(chosen);
    await RolePermissions.updateOne({ role: UserRole.Manager }, { $set: { permissions } }, { upsert: true });
    lastKnown = permissions;
    return permissions;
}
