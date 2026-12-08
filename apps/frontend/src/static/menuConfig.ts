// src/static/menuConfig.ts
import { Permission } from "@robago/shared";
import {
    AlertTriangle,
    ArrowDownToLine,
    ArrowUpFromLine,
    CalendarCheck2,
    Contact,
    Factory,
    Gem,
    GraduationCap,
    HandCoins,
    Handshake,
    History,
    Landmark,
    LayoutDashboard,
    Package,
    LayoutDashboard as OverviewIcon,
    ListPlus,
    MapPin,
    Receipt,
    ReceiptIndianRupee,
    Settings2,
    Table2,
    Tags,
    University,
    Users,
    type LucideIcon,
} from "lucide-react";

export interface SubPage {
    title: string;
    url: string;
    icon: LucideIcon;
}

/** An entry inside a menu group: a page, a smaller group of pages, or something still to come. */
export type MenuChild =
    | SubPage
    | { title: string; icon: LucideIcon; pages: SubPage[] }
    | { title: string; icon: LucideIcon; soon: true };

export interface MenuItem {
    title: string;
    url: string;
    icon: LucideIcon;
    section: "Overview" | "Sales" | "Inventory" | "Finance" | "People" | "Admin";
    /** Path prefix that keeps this item highlighted (defaults to `url`). */
    match?: string;
    /** Shown in the mobile bottom navigation. */
    inBottomNav?: boolean;
    /** Placeholder for a module that is planned but not built yet. */
    soon?: boolean;
    /** Who sees it: only roles holding this permission. Leave out for everyone. */
    permission?: Permission;
    /** Hidden from roles holding this permission (they have the fuller page instead). */
    unless?: Permission;
    /** Sub-pages, shown as an expandable group in the sidebar. */
    children?: MenuChild[];
}

const menuItems: MenuItem[] = [
    { title: "Dashboard", url: "/", icon: LayoutDashboard, section: "Overview", inBottomNav: true },
    {
        title: "Staff",
        url: "/staff/salary",
        match: "/staff",
        icon: Users,
        section: "People",
        permission: Permission.StaffManage,
        inBottomNav: true,
        children: [
            { title: "Salary sheet", url: "/staff/salary", icon: Table2 },
            { title: "Attendance", url: "/staff/attendance", icon: CalendarCheck2 },
            { title: "Loans", url: "/staff/loans", icon: HandCoins },
            { title: "People", url: "/staff/people", icon: Contact },
        ],
    },
    {
        title: "Client visits",
        url: "/crm/schools",
        match: "/crm",
        icon: Handshake,
        section: "Sales",
        permission: Permission.CrmManage,
        children: [
            {
                title: "Schools",
                icon: GraduationCap,
                pages: [
                    { title: "Visits & districts", url: "/crm/schools", icon: MapPin },
                    { title: "Payments", url: "/crm/payments", icon: ReceiptIndianRupee },
                ],
            },
            { title: "Colleges", icon: University, soon: true },
            { title: "Jewellery shops", icon: Gem, soon: true },
            { title: "Other industries", icon: Factory, soon: true },
        ],
    },
    { title: "Inventory", url: "/inventory", icon: Package, section: "Inventory", permission: Permission.InventoryView, inBottomNav: true },
    {
        title: "Alerts",
        url: "/inventory/alerts",
        icon: AlertTriangle,
        section: "Inventory",
        permission: Permission.InventoryView,
    },
    {
        title: "Accounts",
        url: "/accounts/overview",
        match: "/accounts",
        icon: Landmark,
        section: "Finance",
        permission: Permission.AccountsManage,
        children: [
            { title: "Overview", url: "/accounts/overview", icon: OverviewIcon },
            { title: "Creditors · to pay", url: "/accounts/creditors", icon: ArrowUpFromLine },
            { title: "Debtors · to collect", url: "/accounts/debtors", icon: ArrowDownToLine },
            { title: "Activity log", url: "/accounts/activity", icon: History },
        ],
    },
    {
        title: "Expenses",
        url: "/expenses/overview",
        match: "/expenses",
        icon: Receipt,
        section: "Finance",
        permission: Permission.ExpensesManage,
        inBottomNav: true,
        children: [
            { title: "Overview", url: "/expenses/overview", icon: OverviewIcon },
            { title: "Entries", url: "/expenses/entries", icon: ListPlus },
            { title: "Month by month", url: "/expenses/monthly", icon: Table2 },
            { title: "Items", url: "/expenses/items", icon: Tags },
        ],
    },
    {
        title: "Add expense",
        url: "/entry/expenses",
        icon: Receipt,
        section: "Finance",
        permission: Permission.ExpensesEntry,
        unless: Permission.ExpensesManage,
        inBottomNav: true,
    },
    {
        title: "Account entry",
        url: "/entry/accounts",
        icon: Landmark,
        section: "Finance",
        permission: Permission.AccountsEntry,
        unless: Permission.AccountsManage,
        inBottomNav: true,
    },
    {
        title: "Manage",
        url: "/manage/categories",
        match: "/manage",
        icon: Settings2,
        section: "Admin",
        permission: Permission.CatalogManage,
        inBottomNav: true,
    },
];

export function isItemActive(item: MenuItem, pathname: string): boolean {
    if (item.url === "/") return pathname === "/";
    if (item.url === "/inventory/alerts") return pathname.startsWith("/inventory/alerts");
    if (item.url === "/inventory") {
        return pathname === "/inventory" || (pathname.startsWith("/inventory/") && !pathname.startsWith("/inventory/alerts"));
    }
    const prefix = item.match ?? item.url;
    return pathname === prefix || pathname.startsWith(prefix + "/");
}

export default menuItems;
