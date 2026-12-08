// src/permissions.ts
//
// Role-based access control, in one place. A ROLE is just a named list of PERMISSIONS, and both the
// server (every protected route) and the screens (menus, buttons, pages) ask "can this role do X?"
// through the same `can()` — so what a role may do is changed here and nowhere else.
import { UserRole } from "./enums.js";

export const Permission = {
    // --- inventory side ---
    InventoryView: "inventory.view", // stock list, item pages, low-stock alerts, dashboard stock widgets
    InventoryManage: "inventory.manage", // create / edit stock items and their photos
    TransactionsRecord: "transactions.record", // record purchases, production, sales, consumption, adjustments
    TransactionsEdit: "transactions.edit", // change a stock movement after it was recorded
    CatalogManage: "catalog.manage", // add / edit products, categories, warehouses, suppliers, production units
    CatalogDelete: "catalog.delete", // delete any of the above
    // --- money & people side ---
    StaffManage: "staff.manage", // employees, attendance, salaries, advances, payslips
    ExpensesManage: "expenses.manage",
    ExpensesEntry: "expenses.entry", // record an expense, without seeing entries or totals
    AccountsEntry: "accounts.entry", // add a name or a ledger entry, without seeing balances or history
    InventoryValue: "inventory.value", // what the stock is worth, in total
    AccountsManage: "accounts.manage", // creditors, debtors, payments, reminders, activity log
    CrmManage: "crm.manage", // school visits, follow-ups and the schools directory
    UsersManage: "users.manage", // who can log in, and as what
} as const;
export type Permission = (typeof Permission)[keyof typeof Permission];

const ALL = Object.values(Permission);

export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
    [UserRole.SuperAdmin]: ALL,
    [UserRole.Manager]: [
        Permission.InventoryView,
        Permission.InventoryManage,
        Permission.TransactionsRecord,
        Permission.CatalogManage,
        Permission.ExpensesEntry,
        Permission.AccountsEntry,
    ],
};

/** Can this role do this? An unknown or missing role can do nothing. */
export function can(role: string | undefined | null, permission: Permission): boolean {
    const list = ROLE_PERMISSIONS[role as UserRole];
    return Boolean(list?.includes(permission));
}

export const ROLE_LABEL: Record<UserRole, string> = {
    [UserRole.SuperAdmin]: "Super admin",
    [UserRole.Manager]: "Manager",
};

export const ROLE_DESCRIPTION: Record<UserRole, string> = {
    [UserRole.SuperAdmin]: "Everything: staff & salaries, expenses, accounts, client visits, users and all of inventory.",
    [UserRole.Manager]: "What a super admin allows under Manage → Users. Never manages logins.",
};

/** What a super admin can switch on or off for managers. Managing logins is deliberately not here. */
export const MANAGER_OPTIONS: readonly { group: string; items: readonly { permission: Permission; label: string }[] }[] = [
    {
        group: "Inventory",
        items: [
            { permission: Permission.InventoryView, label: "See stock and low-stock alerts" },
            { permission: Permission.InventoryManage, label: "Add new stock items" },
            { permission: Permission.TransactionsRecord, label: "Record stock movements" },
            { permission: Permission.CatalogManage, label: "Add and edit products, categories, godowns and suppliers" },
            { permission: Permission.CatalogDelete, label: "Delete them" },
            { permission: Permission.InventoryValue, label: "See total stock value" },
        ],
    },
    {
        group: "Expenses and accounts",
        items: [
            { permission: Permission.ExpensesEntry, label: "Enter expenses" },
            { permission: Permission.ExpensesManage, label: "See and change all expenses, totals and reports" },
            { permission: Permission.AccountsEntry, label: "Enter account entries" },
            { permission: Permission.AccountsManage, label: "See and change all accounts, balances and reports" },
        ],
    },
    {
        group: "Sales and people",
        items: [
            { permission: Permission.CrmManage, label: "Client visits and their payments" },
            { permission: Permission.StaffManage, label: "Staff, attendance, salaries and loans" },
        ],
    },
];

/** Some permissions are useless without another one: [if you have this, you also have that]. */
export const PERMISSION_NEEDS: readonly [Permission, Permission][] = [
    [Permission.CatalogDelete, Permission.CatalogManage],
    [Permission.InventoryManage, Permission.InventoryView],
    [Permission.TransactionsRecord, Permission.InventoryView],
    [Permission.InventoryValue, Permission.InventoryView],
    [Permission.ExpensesManage, Permission.ExpensesEntry],
    [Permission.AccountsManage, Permission.AccountsEntry],
];

/** Keeps only what may be given to a manager, and adds what each choice depends on. */
export function cleanManagerPermissions(chosen: readonly string[]): Permission[] {
    const allowed = MANAGER_OPTIONS.flatMap((g) => g.items.map((i) => i.permission));
    const set = new Set(allowed.filter((p) => chosen.includes(p)));
    for (const [has, needs] of PERMISSION_NEEDS) if (set.has(has)) set.add(needs);
    return [...set];
}

export function roleLabel(role: string | undefined | null): string {
    return ROLE_LABEL[role as UserRole] ?? "No access";
}
