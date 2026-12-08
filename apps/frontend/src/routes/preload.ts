// src/routes/preload.ts
// Fetches every page's code in the background once the app is up. Without this, the first visit to each page waits for its
// code to download and shows a loading placeholder (a visible blink); with it, pages open instantly. It runs when the
// browser is idle, so it never slows the page you are looking at.
// (Kept next to the router's lazy() imports — if a page is added there, add it here too.)
export function preloadRoutes(): Promise<unknown> {
    return Promise.allSettled([
        import("@/pages/auth/LoginPage"),
        import("@/pages/DashboardPage"),
        import("@/pages/expenses/ExpensesLayout"),
        import("@/pages/expenses/OverviewPage"),
        import("@/pages/expenses/EntriesPage"),
        import("@/pages/expenses/MonthlyPage"),
        import("@/pages/expenses/ItemsPage"),
        import("@/pages/crm/SchoolsPage"),
        import("@/pages/accounts/AccountsLayout"),
        import("@/pages/accounts/OverviewPage"),
        import("@/pages/accounts/CreditorsPage"),
        import("@/pages/accounts/DebtorsPage"),
        import("@/pages/accounts/ActivityPage"),
        import("@/pages/staff/StaffLayout"),
        import("@/pages/staff/SalaryPage"),
        import("@/pages/staff/AttendancePage"),
        import("@/pages/staff/PeoplePage"),
        import("@/pages/staff/LoansPage"),
        import("@/pages/crm/PaymentsPage"),
        import("@/pages/inventory/InventoryListPage"),
        import("@/pages/inventory/InventoryAlertsPage"),
        import("@/pages/inventory/InventoryDetailPage"),
        import("@/pages/manage/ManageLayout"),
        import("@/pages/manage/CategoriesPage"),
        import("@/pages/manage/ProductsPage"),
        import("@/pages/manage/WarehousesPage"),
        import("@/pages/manage/SuppliersPage"),
        import("@/pages/manage/ProductionUnitsPage"),
        import("@/pages/manage/UsersPage"),
        import("@/pages/entry/ExpenseEntryPage"),
        import("@/pages/entry/AccountEntryPage"),
        import("@/pages/NotFound"),
    ]);
}
