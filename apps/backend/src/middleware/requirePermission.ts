// src/middleware/requirePermission.ts
import type { NextFunction, Request, Response } from "express";
import type { Permission } from "@robago/shared";
import { userCan } from "../services/permissions.service.js";
import { ApiError } from "../utils/ApiError.js";

/** Must be mounted after `requireAuth`. Lets the request through only if the user's role holds `permission`
 *  (super admins: everything; managers: what a super admin has allowed). */
export function requirePermission(permission: Permission) {
    return async (req: Request, _res: Response, next: NextFunction) => {
        if (!req.user) return next(ApiError.unauthorized());
        if (!(await userCan(req.user.role, permission))) {
            return next(ApiError.forbidden("You do not have permission to perform this action"));
        }
        next();
    };
}
