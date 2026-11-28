// src/lib/prefetch.ts
// Warms the data cache for the screens people open most, right after sign-in, so a page opens with its numbers already on
// screen instead of a loading placeholder. Every query here uses exactly the same key and fetcher as the screen's own hook,
// so the screen simply finds the data waiting. Only what the signed-in person may open is requested; failures are ignored.
import { Permission } from "@robago/shared";
import * as accountsApi from "@/api/accounts";
import * as crmApi from "@/api/crm";
import * as expensesApi from "@/api/expenses";
import * as staffApi from "@/api/staff";
import { accountKeys } from "@/lib/accounts/store";
import { crmKeys } from "@/lib/crm/store";
import { expenseKeys } from "@/lib/expenses/store";
import { monthKey, monthRange } from "@/lib/expenses/calc";
import queryClient from "@/lib/queryClient";
import { staffKeys } from "@/lib/staff/staffStore";

type Can = (p: Permission) => boolean;

export function prefetchCommonData(can: Can): void {
    const warm = (key: readonly unknown[], fn: () => Promise<unknown>) => void queryClient.prefetchQuery({ queryKey: key, queryFn: fn }).catch(() => {});
    const thisMonth = monthKey(new Date());

    if (can(Permission.StaffManage)) {
        warm(staffKeys.employees(), staffApi.getEmployees);
        warm(staffKeys.ledger(thisMonth), () => staffApi.getLedger(thisMonth));
        warm(staffKeys.loans(), staffApi.getLoans);
    }
    if (can(Permission.ExpensesManage)) {
        const months = monthRange(new Date(), 6);
        warm(expenseKeys.items(), expensesApi.getItems);
        warm(expenseKeys.month(thisMonth), () => expensesApi.getExpenses(thisMonth));
        warm(expenseKeys.range(months[0] as string, months[5] as string), () => expensesApi.getTotals(months[0] as string, months[5] as string));
    }
    if (can(Permission.AccountsManage)) {
        warm(accountKeys.list("creditor", false), () => accountsApi.getAccounts("creditor", false));
        warm(accountKeys.list("debtor", false), () => accountsApi.getAccounts("debtor", false));
        warm(accountKeys.summary(), accountsApi.getSummary);
    }
    if (can(Permission.CrmManage)) {
        warm(crmKeys.list(false), () => crmApi.getSchools(false));
        warm(crmKeys.payments(), crmApi.getPaymentsOverview);
        warm(crmKeys.districts(), crmApi.getDistrictPlan);
    }
}
