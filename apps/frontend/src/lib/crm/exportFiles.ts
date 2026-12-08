// src/lib/crm/exportFiles.ts — PDF / Excel for school payments: one school's payment statement (every order with its
// ledger), and the all-schools payments report. Both carry the Robago letterhead (see lib/export/brand.ts).
import { phonesOf } from "@/lib/crm/meta";
import { format } from "date-fns";
import type { OrderOverviewDTO, SchoolDTO, SchoolOrderDTO } from "@robago/shared";
import type { SheetData } from "write-excel-file/browser";
import {
    BOLD, GREY, HEAD, LINE, MARGIN, MUTED, NAVY, PANEL, compactHeader, dateCell, excelLetterhead, footer, issuedLine,
    issuerLine, letterhead, loadLogo, moneyCell, newDoc, niceDate, put, rs, safe, stamp,
    type Brand,
} from "../export/brand";
import { ENTRY_LABEL, METHOD_LABEL, PAY_STATUS, ledgerRows, orderTotals } from "./payments";

/** "Nagapattinam, Tamil Nadu" — the town is only added when it says something the district doesn't. */
const placeLine = (s: Pick<SchoolDTO, "place" | "state" | "district">) =>
    [s.place, s.district, s.state].filter((v, i, all) => v && all.findIndex((x) => x.trim().toLowerCase() === v.trim().toLowerCase()) === i).join(", ");

/** A reference for this copy of the statement: date, school and time. It identifies the issue; it is not stored. */
export const paymentStatementNo = (school: Pick<SchoolDTO, "id">, now: Date) =>
    `PAY-${format(now, "yyMMdd")}-${school.id.slice(-4).toUpperCase()}-${format(now, "HHmm")}`;

const orderLine = (o: SchoolOrderDTO) =>
    [
        o.title,
        `ordered ${niceDate(o.orderDate)}`,
        // The title often already says "500 pcs" — don't say it twice.
        o.quantity !== null && !o.title.includes(String(o.quantity)) ? `${o.quantity.toLocaleString("en-IN")} pcs` : "",
    ]
        .filter(Boolean)
        .join(" · ");

const entryNote = (e: SchoolOrderDTO["entries"][number]) =>
    e.void ? [e.note, `Voided: ${e.void.reason}`].filter(Boolean).join(" — ") : e.note;

// ======================================================================================================
// One school's payment statement
// ======================================================================================================

export function buildSchoolPaymentXlsx(school: SchoolDTO, orders: SchoolOrderDTO[], brand: Brand = {}) {
    const now = new Date();
    const t = orderTotals(orders);
    const head = ["Date", "Entry", "Amount", "Method", "Reference", "Note", "Next follow-up", "Recorded by", "Pending after"];
    const COLS = head.length;
    const letter = excelLetterhead(COLS, "PAYMENT STATEMENT", [`Statement No. ${paymentStatementNo(school, now)}`, issuedLine(now), issuerLine(brand.issuer)], brand);

    const block = (o: SchoolOrderDTO) => {
        const rows = ledgerRows(o).map(({ entry: e, balanceAfter }) => [
            dateCell(e.date),
            { value: ENTRY_LABEL[e.kind] + (e.void ? " (voided)" : ""), ...(e.void ? { textColor: "#94a3b8", textDecoration: { strikethrough: true } } : {}) },
            e.kind === "followup" ? null : moneyCell(e.amount, e.void ? { textColor: "#94a3b8" } : { textColor: "#15803d" }),
            e.method ? { value: METHOD_LABEL[e.method] ?? e.method } : null,
            e.reference ? { value: e.reference } : null,
            entryNote(e) ? { value: entryNote(e), wrap: true } : null,
            e.nextFollowUp ? dateCell(e.nextFollowUp) : null,
            e.by?.name ? { value: e.by.name } : null,
            e.kind === "followup" || e.void ? null : moneyCell(balanceAfter),
        ]);
        return [
            [],
            [{ value: orderLine(o), fontWeight: "bold", fontSize: 12 }],
            [
                { value: "Order value", ...GREY }, moneyCell(o.amount, BOLD),
                { value: "Received", ...GREY }, moneyCell(o.paid),
                { value: "Pending", ...GREY }, moneyCell(o.balance, BOLD),
                { value: PAY_STATUS[o.status].label, ...BOLD },
            ],
            ...(o.dueDate ? [[{ value: "Full payment expected by", ...GREY }, dateCell(o.dueDate)]] : []),
            ...(o.cancelled ? [[{ value: `Cancelled: ${o.cancelled.reason}`, textColor: "#b91c1c" }]] : []),
            head.map((h, i) => ({ value: h, ...HEAD, align: i === 2 || i === 8 ? ("right" as const) : ("left" as const) })),
            ...rows,
        ];
    };

    return {
        fileName: `Payments-${safe(school.name)}-${stamp()}.xlsx`,
        data: [
            ...letter.rows,
            [{ value: school.name, fontWeight: "bold", fontSize: 13 }],
            [{ value: "Place", ...GREY }, { value: placeLine(school), ...BOLD }],
            ...(school.correspondent ? [[{ value: "Contact", ...GREY }, { value: school.correspondent, ...BOLD }]] : []),
            ...(phonesOf(school).length ? [[{ value: "Phone", ...GREY }, { value: phonesOf(school).join(", "), ...BOLD }]] : []),
            [],
            [{ value: "Total ordered", ...GREY }, moneyCell(t.ordered)],
            [{ value: "Total received", ...GREY }, moneyCell(t.received)],
            [{ value: "Pending", ...BOLD }, moneyCell(t.pending, BOLD)],
            ...orders.flatMap(block),
            [],
            [{ value: "This is a computer-generated statement issued from Robago. Voided entries are excluded from the totals.", fontStyle: "italic", ...GREY }],
        ] as SheetData,
        options: {
            sheet: "Payments",
            columns: [{ width: 18 }, { width: 24 }, { width: 18 }, { width: 15 }, { width: 18 }, { width: 36 }, { width: 16 }, { width: 16 }, { width: 18 }],
            images: letter.images,
        },
    };
}

export async function buildSchoolPaymentPdf(school: SchoolDTO, orders: SchoolOrderDTO[], brand: Brand = {}) {
    const now = new Date();
    const no = paymentStatementNo(school, now);
    const t = orderTotals(orders);
    const doc = await newDoc();
    const { default: autoTable } = await import("jspdf-autotable");
    const W = doc.internal.pageSize.getWidth();
    const H = doc.internal.pageSize.getHeight();
    const running = `Payment statement — ${school.name} · ${no}`;
    const finalY = () => (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 40;
    const newPage = () => {
        doc.addPage();
        compactHeader(doc, { label: running, logo: brand.logo });
        return 26;
    };

    const top = letterhead(doc, {
        docType: "PAYMENT STATEMENT",
        lines: [`Statement No. ${no}`, issuedLine(now), issuerLine(brand.issuer)],
        logo: brand.logo,
    });

    // The school (left) and the three totals (right).
    put(doc, school.name, MARGIN, top + 4, { size: 15, bold: true });
    let y = top + 10;
    const facts: [string, string][] = [
        ["Place", placeLine(school)],
        ...(school.correspondent ? ([["Contact", school.correspondent]] as [string, string][]) : []),
        ...(phonesOf(school).length ? ([["Phone", phonesOf(school).join(", ")]] as [string, string][]) : []),
    ];
    for (const [k, v] of facts) {
        put(doc, k, MARGIN, y, { color: MUTED });
        put(doc, v, MARGIN + 22, y, { bold: true });
        y += 5;
    }
    const boxW = 84;
    const boxX = W - MARGIN - boxW;
    doc.setFillColor(...PANEL);
    doc.setDrawColor(...LINE);
    doc.roundedRect(boxX, top, boxW, 25, 2, 2, "FD");
    let ty = top + 7;
    for (const [k, v, strong] of [
        ["Total ordered", rs(t.ordered), false],
        ["Total received", rs(t.received), false],
        ["Pending", rs(t.pending), true],
    ] as const) {
        put(doc, k, boxX + 4, ty, { color: MUTED });
        put(doc, v, boxX + boxW - 4, ty, { size: strong ? 11 : 9, bold: true, color: strong ? [185, 28, 28] : NAVY, align: "right" });
        ty += 6.5;
    }

    let cursor = Math.max(y, top + 25) + 6;
    if (orders.length === 0) {
        put(doc, "No orders have been logged for this school yet.", MARGIN, cursor + 4, { italic: true, color: MUTED });
        cursor += 10;
    }

    for (const o of orders) {
        // Each order starts with a band; keep it together with at least a few ledger lines.
        if (cursor + 40 > H - 14) cursor = newPage();
        doc.setFillColor(...PANEL);
        doc.setDrawColor(...LINE);
        doc.roundedRect(MARGIN, cursor, W - 2 * MARGIN, 17, 2, 2, "FD");
        put(doc, orderLine(o), MARGIN + 4, cursor + 6.5, { size: 10.5, bold: true });
        const bits = [
            `Value ${rs(o.amount)}`,
            `Received ${rs(o.paid)}`,
            `Pending ${rs(o.balance)}`,
            PAY_STATUS[o.status].label,
            o.dueDate ? `Full payment expected by ${niceDate(o.dueDate)}` : "",
            o.nextFollowUp ? `Next follow-up ${niceDate(o.nextFollowUp)}` : "",
        ].filter(Boolean);
        put(doc, bits.join("   ·   "), MARGIN + 4, cursor + 12.5, { color: MUTED });
        if (o.cancelled) put(doc, `Cancelled: ${o.cancelled.reason}`, W - MARGIN - 4, cursor + 6.5, { bold: true, color: [185, 28, 28], align: "right" });

        const ledger = ledgerRows(o);
        autoTable(doc, {
            startY: cursor + 19,
            margin: { left: MARGIN, right: MARGIN, top: 22, bottom: 15 },
            head: [["Date", "Entry", "Amount", "Method", "Reference", "Note", "Next follow-up", "Recorded by", "Pending after"]],
            body: ledger.length
                ? ledger.map(({ entry: e, balanceAfter }) => [
                      niceDate(e.date),
                      ENTRY_LABEL[e.kind] + (e.void ? " (voided)" : ""),
                      e.kind === "followup" ? "" : rs(e.amount),
                      e.method ? (METHOD_LABEL[e.method] ?? e.method) : "",
                      e.reference,
                      entryNote(e),
                      e.nextFollowUp ? niceDate(e.nextFollowUp) : "",
                      e.by?.name ?? "",
                      e.kind === "followup" || e.void ? "" : rs(balanceAfter),
                  ])
                : [["", "Nothing logged yet", "", "", "", "", "", "", ""]],
            theme: "striped",
            styles: { fontSize: 8, cellPadding: 1.8, overflow: "linebreak" },
            headStyles: { fillColor: NAVY, textColor: 255 },
            columnStyles: { 0: { cellWidth: 23 }, 2: { halign: "right", cellWidth: 30 }, 8: { halign: "right", fontStyle: "bold", cellWidth: 32 } },
            didParseCell: (d) => {
                if (d.section !== "body") return;
                const row = ledger[d.row.index]?.entry;
                if (!row) return;
                if (row.void) d.cell.styles.textColor = [148, 163, 184];
                else if (d.column.index === 2) d.cell.styles.textColor = [21, 128, 61];
            },
            didDrawPage: (d) => {
                if (d.pageNumber > 1) compactHeader(doc, { label: running, logo: brand.logo });
            },
        });
        cursor = finalY() + 8;
    }

    // Closing block: who issued it.
    if (cursor + 24 > H - 14) cursor = newPage();
    const voided = orders.reduce((n, o) => n + o.entries.filter((e) => e.void).length, 0);
    if (voided) {
        put(doc, `${voided} voided ${voided === 1 ? "entry is" : "entries are"} shown in grey and not counted in the totals.`, MARGIN, cursor, { italic: true, color: MUTED });
        cursor += 7;
    }
    doc.setFillColor(...PANEL);
    doc.setDrawColor(...LINE);
    doc.roundedRect(MARGIN, cursor, W - 2 * MARGIN, 19, 2, 2, "FD");
    put(doc, "ISSUED BY", MARGIN + 5, cursor + 6, { size: 7, bold: true, color: MUTED });
    put(doc, brand.issuer ? `${brand.issuer.name} · ${brand.issuer.role}` : "Robago", MARGIN + 5, cursor + 11.5, { size: 10, bold: true });
    put(doc, `via Robago · ${format(now, "d MMM yyyy, h:mm a")}`, MARGIN + 5, cursor + 16, { color: MUTED });
    put(doc, "STATEMENT NO.", W - MARGIN - 5, cursor + 6, { size: 7, bold: true, color: MUTED, align: "right" });
    put(doc, no, W - MARGIN - 5, cursor + 11.5, { size: 10, bold: true, align: "right" });
    put(doc, "Computer-generated; does not require a signature.", W - MARGIN - 5, cursor + 16, { color: MUTED, align: "right" });

    footer(doc, no);
    return { doc, fileName: `Payments-${safe(school.name)}-${stamp()}.pdf` };
}

// ======================================================================================================
// All schools: the payments report
// ======================================================================================================

const reportTotals = (orders: OrderOverviewDTO[]) => orderTotals(orders);

export function buildPaymentsReportXlsx(orders: OrderOverviewDTO[], filterNote: string, brand: Brand = {}) {
    const now = new Date();
    const t = reportTotals(orders);
    const head = ["S.No", "School", "District", "State", "Order", "Order date", "Order value", "Received", "Pending", "Last payment", "Next follow-up", "Due by", "Status"];
    const letter = excelLetterhead(head.length, "SCHOOL PAYMENTS REPORT", [issuedLine(now), issuerLine(brand.issuer), ""], brand);
    const money = new Set([6, 7, 8]);
    return {
        fileName: `School-payments-${stamp()}.xlsx`,
        data: [
            ...letter.rows,
            [{ value: "School payments", fontWeight: "bold", fontSize: 13 }],
            [{ value: `${orders.length} ${orders.length === 1 ? "order" : "orders"}${filterNote ? ` · ${filterNote}` : ""}`, ...GREY }],
            [],
            head.map((h, i) => ({ value: h, ...HEAD, align: money.has(i) ? ("right" as const) : ("left" as const) })),
            ...orders.map((o, i) => [
                { value: i + 1, type: Number },
                { value: o.school.name },
                { value: o.school.district },
                { value: o.school.state },
                { value: o.title },
                dateCell(o.orderDate),
                moneyCell(o.amount),
                moneyCell(o.paid),
                moneyCell(o.balance, BOLD),
                o.lastPayment ? dateCell(o.lastPayment.date) : null,
                o.nextFollowUp ? dateCell(o.nextFollowUp) : null,
                o.dueDate ? dateCell(o.dueDate) : null,
                { value: PAY_STATUS[o.status].label },
            ]),
            [null, { value: "Total", ...BOLD }, null, null, null, null, moneyCell(t.ordered, BOLD), moneyCell(t.received, BOLD), moneyCell(t.pending, BOLD), null, null, null, null],
        ] as SheetData,
        options: {
            sheet: "Payments",
            columns: [{ width: 7 }, { width: 30 }, { width: 18 }, { width: 16 }, { width: 26 }, { width: 14 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 14 }, { width: 15 }, { width: 14 }, { width: 16 }],
            images: letter.images,
        },
    };
}

export async function buildPaymentsReportPdf(orders: OrderOverviewDTO[], filterNote: string, brand: Brand = {}) {
    const now = new Date();
    const t = reportTotals(orders);
    const doc = await newDoc();
    const { default: autoTable } = await import("jspdf-autotable");
    let y = letterhead(doc, { docType: "SCHOOL PAYMENTS REPORT", lines: [issuedLine(now), issuerLine(brand.issuer)], logo: brand.logo });
    put(doc, "School payments", MARGIN, y + 3, { size: 14, bold: true });
    put(doc, `${orders.length} ${orders.length === 1 ? "order" : "orders"}${filterNote ? ` · ${filterNote}` : ""}`, MARGIN, y + 9, { color: MUTED });
    y += 14;
    autoTable(doc, {
        startY: y,
        margin: { left: MARGIN, right: MARGIN, top: 22, bottom: 15 },
        head: [["S.No", "School", "District", "Order", "Order value", "Received", "Pending", "Next follow-up", "Due by", "Status"]],
        body: orders.map((o, i) => [
            String(i + 1),
            o.school.name,
            `${o.school.district}${o.school.state === "Tamil Nadu" ? "" : `, ${o.school.state}`}`,
            `${o.title}\n${niceDate(o.orderDate)}`,
            rs(o.amount),
            rs(o.paid),
            rs(o.balance),
            o.nextFollowUp ? niceDate(o.nextFollowUp) : "",
            o.dueDate ? niceDate(o.dueDate) : "",
            PAY_STATUS[o.status].label,
        ]),
        foot: [["", "Total", "", "", rs(t.ordered), rs(t.received), rs(t.pending), "", "", ""]],
        showFoot: "lastPage",
        theme: "striped",
        styles: { fontSize: 8, cellPadding: 1.8, overflow: "linebreak" },
        headStyles: { fillColor: NAVY, textColor: 255 },
        footStyles: { fillColor: [241, 245, 249], textColor: NAVY, fontStyle: "bold" },
        columnStyles: { 0: { cellWidth: 11 }, 4: { halign: "right", cellWidth: 28 }, 5: { halign: "right", cellWidth: 28 }, 6: { halign: "right", fontStyle: "bold", cellWidth: 28 } },
        didParseCell: (d) => {
            if (d.section === "body" && d.column.index === 9) {
                const s = String(d.cell.raw);
                d.cell.styles.fontStyle = "bold";
                d.cell.styles.textColor = s === "Fully paid" ? [21, 128, 61] : s === "Nothing received" ? [185, 28, 28] : s === "Cancelled" ? [148, 163, 184] : [161, 98, 7];
            }
        },
        didDrawPage: (d) => {
            if (d.pageNumber > 1) compactHeader(doc, { label: "School payments report", logo: brand.logo });
        },
    });
    footer(doc, "");
    return { doc, fileName: `School-payments-${stamp()}.pdf` };
}

// ---- downloads (the libraries are loaded only when someone clicks) -------------------------------------

export async function downloadSchoolPayments(kind: "pdf" | "xlsx", school: SchoolDTO, orders: SchoolOrderDTO[], issuer: Brand["issuer"]) {
    const logo = await loadLogo();
    if (kind === "pdf") {
        const { doc, fileName } = await buildSchoolPaymentPdf(school, orders, { issuer, logo });
        doc.save(fileName);
    } else {
        const [{ default: writeExcelFile }] = await Promise.all([import("write-excel-file/browser")]);
        const { data, options, fileName } = buildSchoolPaymentXlsx(school, orders, { issuer, logo });
        await writeExcelFile(data, options).toFile(fileName);
    }
}

export async function downloadPaymentsReport(kind: "pdf" | "xlsx", orders: OrderOverviewDTO[], filterNote: string, issuer: Brand["issuer"]) {
    const logo = await loadLogo();
    if (kind === "pdf") {
        const { doc, fileName } = await buildPaymentsReportPdf(orders, filterNote, { issuer, logo });
        doc.save(fileName);
    } else {
        const { default: writeExcelFile } = await import("write-excel-file/browser");
        const { data, options, fileName } = buildPaymentsReportXlsx(orders, filterNote, { issuer, logo });
        await writeExcelFile(data, options).toFile(fileName);
    }
}
