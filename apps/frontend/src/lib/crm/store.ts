// src/lib/crm/store.ts
// School-visit data from the API. Lists refresh by themselves every 15 seconds, so when a colleague logs a visit from
// another town you see it (and who made it) without reloading. After any change, everything is re-read from the server.
import { useQuery } from "@tanstack/react-query";
import type {
    CreateOrderEntryInput,
    CreateOrderInput,
    CreateSchoolInput,
    DistrictPlanDTO,
    LogVisitInput,
    SetDistrictImportantInput,
    UpdateOrderInput,
    UpdateSchoolInput,
    UpdateVisitInput,
} from "@robago/shared";
import * as api from "@/api/crm";
import queryClient from "@/lib/queryClient";

const LIVE_MS = 15_000;
const live = { refetchInterval: LIVE_MS, refetchIntervalInBackground: false } as const;

export const crmKeys = {
    all: ["crm"] as const,
    list: (archived: boolean) => ["crm", "schools", archived] as const,
    detail: (id: string) => ["crm", "school", id] as const,
    payments: () => ["crm", "payments"] as const,
    districts: () => ["crm", "districts"] as const,
};

export function useSchools(archived = false) {
    return useQuery({ queryKey: crmKeys.list(archived), queryFn: () => api.getSchools(archived), ...live });
}
export function useSchoolDetail(id: string | null) {
    return useQuery({
        queryKey: crmKeys.detail(id ?? ""),
        queryFn: () => api.getSchool(id as string),
        enabled: Boolean(id),
        ...live,
    });
}

/** Every order across all schools — the payments screen and its exports. */
export function usePaymentsOverview() {
    return useQuery({ queryKey: crmKeys.payments(), queryFn: api.getPaymentsOverview, ...live });
}
/** The districts starred as important. */
export function useDistrictPlan() {
    return useQuery({ queryKey: crmKeys.districts(), queryFn: api.getDistrictPlan });
}

const refresh = () => queryClient.invalidateQueries({ queryKey: crmKeys.all });

export const crmActions = {
    async createSchool(input: CreateSchoolInput) {
        const r = await api.createSchool(input);
        await refresh();
        return r;
    },
    async updateSchool(id: string, input: UpdateSchoolInput) {
        const r = await api.updateSchool(id, input);
        await refresh();
        return r;
    },
    async logVisit(id: string, input: LogVisitInput) {
        const r = await api.logVisit(id, input);
        await refresh();
        return r;
    },
    async updateVisit(visitId: string, input: UpdateVisitInput) {
        const r = await api.updateVisit(visitId, input);
        await refresh();
        return r;
    },
    async deleteVisit(visitId: string) {
        const r = await api.deleteVisit(visitId);
        await refresh();
        return r;
    },
    // Orders & payments. Everything is re-read afterwards, so the balance shown is always the server's sum.
    async createOrder(schoolId: string, input: CreateOrderInput) {
        const r = await api.createOrder(schoolId, input);
        await refresh();
        return r;
    },
    async updateOrder(orderId: string, input: UpdateOrderInput) {
        const r = await api.updateOrder(orderId, input);
        await refresh();
        return r;
    },
    async cancelOrder(orderId: string, reason: string) {
        const r = await api.cancelOrder(orderId, reason);
        await refresh();
        return r;
    },
    async addOrderEntry(orderId: string, input: CreateOrderEntryInput) {
        const r = await api.addOrderEntry(orderId, input);
        await refresh();
        return r;
    },
    async voidOrderEntry(entryId: string, reason: string) {
        const r = await api.voidOrderEntry(entryId, reason);
        await refresh();
        return r;
    },
    async setDistrictImportant(input: SetDistrictImportantInput) {
        const plan: DistrictPlanDTO[] = await api.setDistrictImportant(input);
        queryClient.setQueryData(crmKeys.districts(), plan);
        return plan;
    },
};
