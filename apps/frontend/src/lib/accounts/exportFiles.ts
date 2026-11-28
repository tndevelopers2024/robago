// src/lib/accounts/exportFiles.ts
// Writes the PDF / Excel files. The two libraries are big, so they are loaded only when someone clicks Export.
// Every file carries the Robago logo and document type, and says who issued it and when, so a
// copy that is emailed or printed can be traced back to the person and the moment it came from Robago.
import { format } from "date-fns";
import type { AccountDTO, AccountKind, EntryDTO } from "@robago/shared";
import type { SheetData } from "write-excel-file/browser";
import { labelsFor, partiesTable, statementTable, type PartiesTable, type StatementTable } from "./exportTables";

import {
    BOLD, GREY, HEAD, MARGIN, NAVY, MUTED, PANEL, LINE, compactHeader, dateCell, excelLetterhead, footer, issuedLine,
    issuerLine, letterhead, loadLogo, moneyCell, newDoc, niceDate, put, rs, safe, stamp,
    type Brand, type Issuer,
} from "../export/brand";

export type { Brand, Issuer, Logo } from "../export/brand";
export { loadLogo } from "../export/brand";

/** A reference for this copy of the statement: date, account and time. It identifies the issue; it is not stored. */
export const statementNo = (account: AccountDTO, now: Date) =>
    `STM-${format(now, "yyMMdd")}-${account.id.slice(-4).toUpperCase()}-${format(now, "HHmm")}`;

export function buildPartiesXlsx(kind: AccountKind, accounts: AccountDTO[], filterNote: string, brand: Brand = {}) {
    const t = partiesTable(kind, accounts, filterNote);
    const l = labelsFor(kind);
    const head = t.head.map((h, i) => ({ value: h, ...HEAD, align: i >= 4 && i <= 6 ? ("right" as const) : ("left" as const) }));
    const body = t.rows.map((r, i) => [
        { value: i + 1, type: Number },
        { value: r.name },
        r.group ? { value: r.group } : null,
        dateCell(r.dueDate),
        moneyCell(r.billed),
        moneyCell(r.paid),
        moneyCell(r.balance, BOLD),
        { value: r.status },
        r.lastPayment ? { value: r.lastPayment } : null,
    ]);
    const total = [
        null,
        { value: "Total", ...BOLD },
        null,
        null,
        moneyCell(t.totals.billed, BOLD),
        moneyCell(t.totals.paid, BOLD),
        moneyCell(t.totals.balance, BOLD),
        null,
        null,
    ];
    const head0 = excelLetterhead(t.head.length, `${l.title.toUpperCase()} REPORT`, [issuedLine(new Date()), issuerLine(brand.issuer), ""], brand);
    return {
        fileName: `${safe(l.title)}-${stamp()}.xlsx`,
        data: [
            ...head0.rows,
            [{ value: t.title, fontWeight: "bold", fontSize: 13 }],
            ...t.subtitle.map((s) => [{ value: s, ...GREY }]),
            [],
            head,
            ...body,
            total,
        ] as SheetData,
        options: {
            sheet: l.title,
            columns: [{ width: 7 }, { width: 32 }, { width: 18 }, { width: 14 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 11 }, { width: 16 }],
            images: head0.images,
        },
    };
}

export function buildStatementXlsx(account: AccountDTO, entries: EntryDTO[], brand: Brand = {}) {
    const now = new Date();
    const t = statementTable(account, entries);
    const l = labelsFor(account.kind);
    const head = t.head.map((h, i) => ({ value: h, ...HEAD, align: i === 2 || i === 7 ? ("right" as const) : ("left" as const) }));
    const body = t.rows.map((r) => [
        dateCell(r.date),
        { value: r.entry, ...(r.voided ? { textColor: "#94a3b8", textDecoration: { strikethrough: true } } : {}) },
        moneyCell(r.amount, r.voided ? { textColor: "#94a3b8" } : { textColor: r.type === "payment" ? "#15803d" : "#b45309" }),
        r.method ? { value: r.method } : null,
        r.reference ? { value: r.reference } : null,
        r.note ? { value: r.note, wrap: true } : null,
        r.by ? { value: r.by } : null,
        moneyCell(r.balanceAfter),
    ]);
    const head0 = excelLetterhead(
        t.head.length,
        "ACCOUNT STATEMENT",
        [`Statement No. ${statementNo(account, now)}`, issuedLine(now), issuerLine(brand.issuer)],
        brand,
    );
    return {
        fileName: `Statement-${safe(account.name)}-${stamp()}.xlsx`,
        data: [
            ...head0.rows,
            [{ value: account.name, fontWeight: "bold", fontSize: 13 }],
            ...t.facts.map(([k, v]) => [{ value: k, ...GREY }, { value: v, ...BOLD }]),
            [],
            [{ value: "Total billed", ...GREY }, moneyCell(t.totals.billed)],
            [{ value: `Total ${l.paidWord.toLowerCase()}`, ...GREY }, moneyCell(t.totals.paid)],
            [{ value: "Pending", ...BOLD }, moneyCell(t.totals.balance, BOLD)],
            [],
            head,
            ...body,
            [],
            [{ value: "This is a computer-generated statement issued from Robago. Voided entries are excluded from the totals.", fontStyle: "italic", ...GREY }],
        ] as SheetData,
        options: {
            sheet: "Statement",
            columns: [{ width: 18 }, { width: 26 }, { width: 18 }, { width: 15 }, { width: 18 }, { width: 38 }, { width: 16 }, { width: 18 }],
            images: head0.images,
        },
    };
}

export async function downloadPartiesXlsx(kind: AccountKind, accounts: AccountDTO[], filterNote: string, issuer?: Issuer | null) {
    const [{ default: writeExcelFile }, logo] = await Promise.all([import("write-excel-file/browser"), loadLogo()]);
    const { data, options, fileName } = buildPartiesXlsx(kind, accounts, filterNote, { issuer, logo });
    await writeExcelFile(data, options).toFile(fileName);
}

export async function downloadStatementXlsx(account: AccountDTO, entries: EntryDTO[], issuer?: Issuer | null) {
    const [{ default: writeExcelFile }, logo] = await Promise.all([import("write-excel-file/browser"), loadLogo()]);
    const { data, options, fileName } = buildStatementXlsx(account, entries, { issuer, logo });
    await writeExcelFile(data, options).toFile(fileName);
}

export async function buildPartiesPdf(kind: AccountKind, accounts: AccountDTO[], filterNote: string, brand: Brand = {}) {
    const t: PartiesTable = partiesTable(kind, accounts, filterNote);
    const l = labelsFor(kind);
    const doc = await newDoc();
    const { default: autoTable } = await import("jspdf-autotable");
    const now = new Date();
    const docType = `${l.title.toUpperCase()} REPORT`;

    let y = letterhead(doc, { docType, lines: [issuedLine(now), issuerLine(brand.issuer)], logo: brand.logo });
    put(doc, t.title, MARGIN, y + 3, { size: 14, bold: true });
    put(doc, t.subtitle[0] ?? "", MARGIN, y + 9, { color: MUTED });
    y += 14;

    autoTable(doc, {
        startY: y,
        margin: { left: MARGIN, right: MARGIN, top: 22, bottom: 15 },
        head: [t.head],
        body: t.rows.map((r, i) => [String(i + 1), r.name, r.group, niceDate(r.dueDate), rs(r.billed), rs(r.paid), rs(r.balance), r.status, r.lastPayment]),
        foot: [["", "Total", "", "", rs(t.totals.billed), rs(t.totals.paid), rs(t.totals.balance), "", ""]],
        showFoot: "lastPage",
        theme: "striped",
        styles: { fontSize: 8.5, cellPadding: 2 },
        headStyles: { fillColor: NAVY, textColor: 255 },
        footStyles: { fillColor: [241, 245, 249], textColor: NAVY, fontStyle: "bold" },
        columnStyles: { 0: { cellWidth: 12 }, 4: { halign: "right" }, 5: { halign: "right" }, 6: { halign: "right", fontStyle: "bold" } },
        didParseCell: (d) => {
            if (d.section === "body" && d.column.index === 7) {
                const s = String(d.cell.raw);
                d.cell.styles.textColor = s === "Overdue" ? [185, 28, 28] : s === "Settled" ? [21, 128, 61] : [161, 98, 7];
                d.cell.styles.fontStyle = "bold";
            }
        },
        didDrawPage: (d) => {
            if (d.pageNumber > 1) compactHeader(doc, { label: t.title, logo: brand.logo });
        },
    });
    footer(doc, "");
    return { doc, fileName: `${safe(l.title)}-${stamp()}.pdf` };
}

export async function buildStatementPdf(account: AccountDTO, entries: EntryDTO[], brand: Brand = {}) {
    const now = new Date();
    const t: StatementTable = statementTable(account, entries);
    const l = labelsFor(account.kind);
    const no = statementNo(account, now);
    // Landscape: a ledger has many columns, and amounts must never wrap onto two lines.
    const doc = await newDoc();
    const { default: autoTable } = await import("jspdf-autotable");
    const W = doc.internal.pageSize.getWidth();
    const H = doc.internal.pageSize.getHeight();

    const top = letterhead(doc, {
        docType: "ACCOUNT STATEMENT",
        lines: [`Statement No. ${no}`, issuedLine(now), issuerLine(brand.issuer)],
        logo: brand.logo,
    });

    // Who the statement is for (left) and the three totals (right).
    put(doc, account.name, MARGIN, top + 4, { size: 15, bold: true });
    let y = top + 10;
    for (const [k, v] of t.facts.slice(1)) {
        put(doc, k, MARGIN, y, { color: MUTED });
        put(doc, v, MARGIN + 22, y, { bold: true });
        y += 5;
    }
    const boxW = 84;
    const boxX = W - MARGIN - boxW;
    doc.setFillColor(...PANEL);
    doc.setDrawColor(...LINE);
    doc.roundedRect(boxX, top, boxW, 25, 2, 2, "FD");
    const totals: [string, string, boolean][] = [
        ["Total billed", rs(t.totals.billed), false],
        [`Total ${l.paidWord.toLowerCase()}`, rs(t.totals.paid), false],
        ["Pending", rs(t.totals.balance), true],
    ];
    let ty = top + 7;
    for (const [k, v, strong] of totals) {
        put(doc, k, boxX + 4, ty, { color: MUTED });
        put(doc, v, boxX + boxW - 4, ty, { size: strong ? 11 : 9, bold: true, color: strong ? [185, 28, 28] : NAVY, align: "right" });
        ty += 6.5;
    }

    autoTable(doc, {
        startY: Math.max(y, top + 25) + 5,
        margin: { left: MARGIN, right: MARGIN, top: 22, bottom: 15 },
        head: [t.head],
        body: t.rows.map((r) => [niceDate(r.date), r.entry, rs(r.amount), r.method, r.reference, r.note, r.by, rs(r.balanceAfter)]),
        theme: "striped",
        styles: { fontSize: 8, cellPadding: 1.8, overflow: "linebreak" },
        headStyles: { fillColor: NAVY, textColor: 255 },
        columnStyles: {
            0: { cellWidth: 24 },
            2: { halign: "right", cellWidth: 32 },
            7: { halign: "right", fontStyle: "bold", cellWidth: 34 },
        },
        didParseCell: (d) => {
            if (d.section !== "body") return;
            const row = t.rows[d.row.index];
            if (!row) return;
            if (row.voided) d.cell.styles.textColor = [148, 163, 184];
            else if (d.column.index === 2) d.cell.styles.textColor = row.type === "payment" ? [21, 128, 61] : [161, 98, 7];
        },
        didDrawPage: (d) => {
            if (d.pageNumber > 1) compactHeader(doc, { label: `Statement — ${account.name} · ${no}`, logo: brand.logo });
        },
    });

    // Closing block: the "issued by" confirmation. Kept together on one page.
    let fy = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 40) + 6;
    if (fy + 30 > H - 14) {
        doc.addPage();
        compactHeader(doc, { label: `Statement — ${account.name} · ${no}`, logo: brand.logo });
        fy = 26;
    }
    if (t.voidedCount) {
        put(doc, `${t.voidedCount} voided ${t.voidedCount === 1 ? "entry is" : "entries are"} shown in grey and not counted in the totals.`, MARGIN, fy, { italic: true, color: MUTED });
        fy += 7;
    }
    doc.setFillColor(...PANEL);
    doc.setDrawColor(...LINE);
    doc.roundedRect(MARGIN, fy, W - 2 * MARGIN, 19, 2, 2, "FD");
    put(doc, "ISSUED BY", MARGIN + 5, fy + 6, { size: 7, bold: true, color: MUTED });
    put(doc, brand.issuer ? `${brand.issuer.name} · ${brand.issuer.role}` : "Robago", MARGIN + 5, fy + 11.5, { size: 10, bold: true });
    put(doc, `via Robago · ${format(now, "d MMM yyyy, h:mm a")}`, MARGIN + 5, fy + 16, { color: MUTED });
    put(doc, "STATEMENT NO.", W - MARGIN - 5, fy + 6, { size: 7, bold: true, color: MUTED, align: "right" });
    put(doc, no, W - MARGIN - 5, fy + 11.5, { size: 10, bold: true, align: "right" });
    put(doc, "Computer-generated; does not require a signature.", W - MARGIN - 5, fy + 16, { color: MUTED, align: "right" });

    footer(doc, no);
    return { doc, fileName: `Statement-${safe(account.name)}-${stamp()}.pdf` };
}

export async function downloadPartiesPdf(kind: AccountKind, accounts: AccountDTO[], filterNote: string, issuer?: Issuer | null) {
    const { doc, fileName } = await buildPartiesPdf(kind, accounts, filterNote, { issuer, logo: await loadLogo() });
    doc.save(fileName);
}

export async function downloadStatementPdf(account: AccountDTO, entries: EntryDTO[], issuer?: Issuer | null) {
    const { doc, fileName } = await buildStatementPdf(account, entries, { issuer, logo: await loadLogo() });
    doc.save(fileName);
}
