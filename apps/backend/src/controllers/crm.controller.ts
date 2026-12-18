// src/controllers/crm.controller.ts
import type { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import * as crm from "../services/crm.service.js";
import type {
    CreateOrderEntryInput,
    CreateOrderInput,
    CreateSchoolInput,
    LogVisitInput,
    ReasonInput,
    SchoolListQuery,
    SetDistrictImportantInput,
    UpdateOrderInput,
    UpdateSchoolInput,
    UpdateVisitInput,
} from "@robago/shared";
import * as orders from "../services/crmOrders.service.js";

const id = (req: Request) => req.params.id as string;
const actor = (req: Request) => crm.resolveActor(req.user);

export const list = asyncHandler(async (req: Request, res: Response) => {
    const q = (req as Request & { validatedQuery: SchoolListQuery }).validatedQuery;
    res.status(200).json(await crm.listSchools(q.archived === "true"));
});
export const detail = asyncHandler(async (req: Request, res: Response) => {
    res.status(200).json(await crm.getSchoolDetail(id(req)));
});
export const create = asyncHandler(async (req: Request, res: Response) => {
    res.status(201).json(await crm.createSchool(req.body as CreateSchoolInput, await actor(req)));
});
export const update = asyncHandler(async (req: Request, res: Response) => {
    res.status(200).json(await crm.updateSchool(id(req), req.body as UpdateSchoolInput, await actor(req)));
});
export const addVisit = asyncHandler(async (req: Request, res: Response) => {
    res.status(201).json(await crm.logVisit(id(req), req.body as LogVisitInput, await actor(req)));
});
export const editVisit = asyncHandler(async (req: Request, res: Response) => {
    res.status(200).json(await crm.updateVisit(id(req), req.body as UpdateVisitInput, await actor(req)));
});
export const removeVisit = asyncHandler(async (req: Request, res: Response) => {
    res.status(200).json(await crm.deleteVisit(id(req), await actor(req)));
});

// ---- orders & payments (every change answers with the school's refreshed detail, ledger included) ----------------

export const addOrder = asyncHandler(async (req: Request, res: Response) => {
    const schoolId = await orders.createOrder(id(req), req.body as CreateOrderInput, await actor(req));
    res.status(201).json(await crm.getSchoolDetail(schoolId));
});
export const editOrder = asyncHandler(async (req: Request, res: Response) => {
    const schoolId = await orders.updateOrder(id(req), req.body as UpdateOrderInput);
    res.status(200).json(await crm.getSchoolDetail(schoolId));
});
export const cancelOrder = asyncHandler(async (req: Request, res: Response) => {
    const schoolId = await orders.cancelOrder(id(req), (req.body as ReasonInput).reason, await actor(req));
    res.status(200).json(await crm.getSchoolDetail(schoolId));
});
export const addEntry = asyncHandler(async (req: Request, res: Response) => {
    const schoolId = await orders.addOrderEntry(id(req), req.body as CreateOrderEntryInput, await actor(req));
    res.status(201).json(await crm.getSchoolDetail(schoolId));
});
export const voidEntry = asyncHandler(async (req: Request, res: Response) => {
    const schoolId = await orders.voidOrderEntry(id(req), (req.body as ReasonInput).reason, await actor(req));
    res.status(200).json(await crm.getSchoolDetail(schoolId));
});
export const paymentsOverview = asyncHandler(async (_req: Request, res: Response) => {
    res.status(200).json(await orders.listOrderOverview());
});

// ---- district plan -------------------------------------------------------------------------------------------

export const districtPlan = asyncHandler(async (_req: Request, res: Response) => {
    res.status(200).json(await orders.listDistrictPlan());
});
export const setDistrictImportant = asyncHandler(async (req: Request, res: Response) => {
    res.status(200).json(await orders.setDistrictImportant(req.body as SetDistrictImportantInput));
});
