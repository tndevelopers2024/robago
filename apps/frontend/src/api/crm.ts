// src/api/crm.ts
import { axiosInstance } from "@/lib/axiosInstance";
import type {
    CreateOrderEntryInput,
    CreateOrderInput,
    CreateSchoolInput,
    DistrictPlanDTO,
    LogVisitInput,
    OrderOverviewDTO,
    SchoolDetailDTO,
    SchoolDTO,
    SetDistrictImportantInput,
    UpdateOrderInput,
    UpdateSchoolInput,
    UpdateVisitInput,
} from "@robago/shared";

export async function getSchools(archived = false): Promise<SchoolDTO[]> {
    return (await axiosInstance.get<SchoolDTO[]>("/crm/schools", { params: archived ? { archived: "true" } : {} }))
        .data;
}
export async function getSchool(id: string): Promise<SchoolDetailDTO> {
    return (await axiosInstance.get<SchoolDetailDTO>(`/crm/schools/${id}`)).data;
}
export async function createSchool(input: CreateSchoolInput): Promise<SchoolDTO> {
    return (await axiosInstance.post<SchoolDTO>("/crm/schools", input)).data;
}
export async function updateSchool(id: string, input: UpdateSchoolInput): Promise<SchoolDTO> {
    return (await axiosInstance.patch<SchoolDTO>(`/crm/schools/${id}`, input)).data;
}
export async function logVisit(id: string, input: LogVisitInput): Promise<SchoolDetailDTO> {
    return (await axiosInstance.post<SchoolDetailDTO>(`/crm/schools/${id}/visits`, input)).data;
}
export async function updateVisit(visitId: string, input: UpdateVisitInput): Promise<SchoolDetailDTO> {
    return (await axiosInstance.patch<SchoolDetailDTO>(`/crm/visits/${visitId}`, input)).data;
}
export async function deleteVisit(visitId: string): Promise<SchoolDetailDTO> {
    return (await axiosInstance.delete<SchoolDetailDTO>(`/crm/visits/${visitId}`)).data;
}

// ---- orders & payments (each change answers with the school's refreshed detail, ledger included) ---------------

export async function getPaymentsOverview(): Promise<OrderOverviewDTO[]> {
    return (await axiosInstance.get<OrderOverviewDTO[]>("/crm/payments")).data;
}
export async function createOrder(schoolId: string, input: CreateOrderInput): Promise<SchoolDetailDTO> {
    return (await axiosInstance.post<SchoolDetailDTO>(`/crm/schools/${schoolId}/orders`, input)).data;
}
export async function updateOrder(orderId: string, input: UpdateOrderInput): Promise<SchoolDetailDTO> {
    return (await axiosInstance.patch<SchoolDetailDTO>(`/crm/orders/${orderId}`, input)).data;
}
export async function cancelOrder(orderId: string, reason: string): Promise<SchoolDetailDTO> {
    return (await axiosInstance.post<SchoolDetailDTO>(`/crm/orders/${orderId}/cancel`, { reason })).data;
}
export async function addOrderEntry(orderId: string, input: CreateOrderEntryInput): Promise<SchoolDetailDTO> {
    return (await axiosInstance.post<SchoolDetailDTO>(`/crm/orders/${orderId}/entries`, input)).data;
}
export async function voidOrderEntry(entryId: string, reason: string): Promise<SchoolDetailDTO> {
    return (await axiosInstance.post<SchoolDetailDTO>(`/crm/order-entries/${entryId}/void`, { reason })).data;
}

// ---- district plan ---------------------------------------------------------------------------------------------

export async function getDistrictPlan(): Promise<DistrictPlanDTO[]> {
    return (await axiosInstance.get<DistrictPlanDTO[]>("/crm/districts")).data;
}
export async function setDistrictImportant(input: SetDistrictImportantInput): Promise<DistrictPlanDTO[]> {
    return (await axiosInstance.put<DistrictPlanDTO[]>("/crm/districts/important", input)).data;
}
