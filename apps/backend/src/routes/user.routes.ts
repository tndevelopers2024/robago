// src/routes/user.routes.ts
import { Router } from "express";
import * as userController from "../controllers/user.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requirePermission } from "../middleware/requirePermission.js";
import { validateBody } from "../middleware/validate.js";
import { createUserSchema, updateUserSchema, managerPermissionsSchema, Permission } from "@robago/shared";
import { asyncHandler } from "../utils/asyncHandler.js";
import { permissionsFor, setManagerPermissions } from "../services/permissions.service.js";

const router = Router();
router.use(requireAuth, requirePermission(Permission.UsersManage));

router.get("/", userController.list);
router.get(
    "/manager-permissions",
    asyncHandler(async (_req, res) => {
        res.json({ permissions: await permissionsFor("manager") });
    }),
);
router.put(
    "/manager-permissions",
    validateBody(managerPermissionsSchema),
    asyncHandler(async (req, res) => {
        res.json({ permissions: await setManagerPermissions((req.body as { permissions: string[] }).permissions) });
    }),
);
router.post("/", validateBody(createUserSchema), userController.create);
router.patch("/:phoneNumber", validateBody(updateUserSchema), userController.update);
router.delete("/:phoneNumber", userController.remove);

export default router;
