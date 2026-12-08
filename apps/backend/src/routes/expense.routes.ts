// src/routes/expense.routes.ts
import { Router } from "express";
import * as expenseController from "../controllers/expense.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requirePermission } from "../middleware/requirePermission.js";
import { validateBody, validateQuery } from "../middleware/validate.js";
import {
    createExpenseItemSchema,
    createExpensesBulkSchema,
    createExpenseSchema,
    expenseMonthQuerySchema,
    expenseRangeQuerySchema,
    updateExpenseItemSchema,
    updateExpenseSchema,
    Permission,
} from "@robago/shared";

const router = Router();

router.use(requireAuth);

// Recording spending: the item names and "add" only. Neither returns anyone else's entries or any total.
const canEnter = requirePermission(Permission.ExpensesEntry);
router.get("/items", canEnter, expenseController.listItems);
router.post("/bulk", canEnter, validateBody(createExpensesBulkSchema), expenseController.createMany);
router.post("/", canEnter, validateBody(createExpenseSchema), expenseController.create);

// Everything else (seeing, changing, totals) is for super admins.
router.use(requirePermission(Permission.ExpensesManage));

// Fixed paths first, then "/:id".
router.post("/items", validateBody(createExpenseItemSchema), expenseController.createItem);
router.patch("/items/:id", validateBody(updateExpenseItemSchema), expenseController.updateItem);
router.delete("/items/:id", expenseController.removeItem);

router.get("/totals", validateQuery(expenseRangeQuerySchema), expenseController.totals);

router.get("/", validateQuery(expenseMonthQuerySchema), expenseController.list);
router.patch("/:id", validateBody(updateExpenseSchema), expenseController.update);
router.delete("/:id", expenseController.remove);

export default router;
