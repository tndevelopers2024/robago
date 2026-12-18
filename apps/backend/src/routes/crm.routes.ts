// src/routes/crm.routes.ts — school visits.
import { Router } from "express";
import * as c from "../controllers/crm.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requirePermission } from "../middleware/requirePermission.js";
import { validateBody, validateQuery } from "../middleware/validate.js";
import {
    createOrderEntrySchema,
    createOrderSchema,
    createSchoolSchema,
    logVisitSchema,
    Permission,
    reasonSchema,
    schoolListQuerySchema,
    setDistrictImportantSchema,
    updateOrderSchema,
    updateSchoolSchema,
    updateVisitSchema,
} from "@robago/shared";

const router = Router();
router.use(requireAuth, requirePermission(Permission.CrmManage));

router.get("/schools", validateQuery(schoolListQuerySchema), c.list);
router.post("/schools", validateBody(createSchoolSchema), c.create);
router.get("/schools/:id", c.detail);
router.patch("/schools/:id", validateBody(updateSchoolSchema), c.update);
router.post("/schools/:id/visits", validateBody(logVisitSchema), c.addVisit);
router.patch("/visits/:id", validateBody(updateVisitSchema), c.editVisit);
router.delete("/visits/:id", c.removeVisit);

// Orders a school confirmed, and the payments / follow-ups logged against them.
router.get("/payments", c.paymentsOverview);
router.post("/schools/:id/orders", validateBody(createOrderSchema), c.addOrder);
router.patch("/orders/:id", validateBody(updateOrderSchema), c.editOrder);
router.post("/orders/:id/cancel", validateBody(reasonSchema), c.cancelOrder);
router.post("/orders/:id/entries", validateBody(createOrderEntrySchema), c.addEntry);
router.post("/order-entries/:id/void", validateBody(reasonSchema), c.voidEntry);

// Which districts are starred as important.
router.get("/districts", c.districtPlan);
router.put("/districts/important", validateBody(setDistrictImportantSchema), c.setDistrictImportant);

export default router;
