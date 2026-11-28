// src/lib/export/brand.ts
// The Robago look shared by every PDF / Excel export: the logo letterhead, who issued the file and when, money and date
// formats, page footers. Accounts statements and school payment statements both build on this, so they look identical.
import { format, parseISO } from "date-fns";

// ---- who/what issued the file -------------------------------------------------------------

/** The signed-in person exporting — printed on the file. */
export interface Issuer {
    name: string;
    /** Already readable, e.g. "Super admin". */
    role: string;
}

export interface Logo {
    /** `data:image/png;base64,…` for the PDF. */
    dataUrl: string;
    bytes: Uint8Array;
}

export interface Brand {
    issuer?: Issuer | null;
    logo?: Logo | null;
}

let logoPromise: Promise<Logo | null> | null = null;

/** Loads the Robago logo once. If it can't be loaded the files still export, with a text wordmark instead. */
export function loadLogo(): Promise<Logo | null> {
    logoPromise ??= (async () => {
        try {
            const res = await fetch("/images/robago-logo.png");
            if (!res.ok) return null;
            const bytes = new Uint8Array(await res.arrayBuffer());
            let bin = "";
            for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
            return { dataUrl: `data:image/png;base64,${btoa(bin)}`, bytes };
        } catch {
            return null;
        }
    })().then((logo) => {
        if (!logo) logoPromise = null; // try again next time rather than remembering a failure
        return logo;
    });
    return logoPromise;
}

export const issuedLine = (now: Date) => `Issued ${format(now, "d MMM yyyy, h:mm a")}`;
export const issuerLine = (i?: Issuer | null) => (i ? `by ${i.name} (${i.role})` : "");

// ---- shared formatting --------------------------------------------------------------------

const inr = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** The standard PDF fonts have no ₹ glyph, so PDFs print "Rs." (same as the payslip). */
export const rs = (n: number) => `${n < 0 ? "-" : ""}Rs. ${inr.format(Math.abs(n))}`;
export const niceDate = (iso: string) => (iso ? format(parseISO(iso), "d MMM yyyy") : "");

export const safe = (s: string) => s.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "accounts";
export const stamp = () => format(new Date(), "yyyy-MM-dd");

// ---- Excel ---------------------------------------------------------------------------------

// Indian digit grouping (12,34,567.00). Excel number-format conditions pick the pattern by size.
export const INR_FORMAT = "[>=10000000]##\\,##\\,##\\,##0.00;[>=100000]##\\,##\\,##0.00;##,##0.00";
export const HEAD = { fontWeight: "bold" as const, backgroundColor: "#0f172a", textColor: "#ffffff" };
export const BOLD = { fontWeight: "bold" as const };
export const GREY = { textColor: "#64748b" };

/** A calendar day as a real Excel date. Noon UTC keeps it on the same day in any timezone. */
export const day = (iso: string) => (iso ? new Date(`${iso}T12:00:00Z`) : null);
export const dateCell = (iso: string) =>
    iso ? { value: day(iso) as Date, type: Date, format: "dd mmm yyyy", align: "left" as const } : null;
export const moneyCell = (value: number, extra: object = {}) => ({ value, type: Number, format: INR_FORMAT, ...extra });

/** The letterhead rows at the top of a sheet, plus the logo image that sits over the top-left corner. */
export function excelLetterhead(cols: number, docType: string, lines: string[], brand: Brand) {
    const row = (left: object | null, right: object | null) => {
        const r: (object | null)[] = Array(cols).fill(null);
        r[1] = left;
        r[cols - 1] = right;
        return r;
    };
    const right = (v: string, extra: object = {}) => (v ? { value: v, align: "right" as const, ...GREY, ...extra } : null);
    const rows = [
        row(null, { value: docType, fontWeight: "bold", fontSize: 13, align: "right", alignVertical: "center", height: 40 }),
        row(null, right(lines[0] ?? "")),
        row(null, right(lines[1] ?? "")),
        row(null, right(lines[2] ?? "")),
        [],
    ];
    const images = brand.logo
        ? [
              {
                  content: new Blob([brand.logo.bytes as BlobPart], { type: "image/png" }),
                  contentType: "image/png",
                  width: 48,
                  height: 48,
                  dpi: 96,
                  anchor: { row: 1, column: 1 },
                  offsetX: 4,
                  offsetY: 3,
                  title: "Robago",
              },
          ]
        : [];
    return { rows, images, count: rows.length };
}


// ---- PDF -----------------------------------------------------------------------------------

export type RGB = [number, number, number];
export const NAVY: RGB = [15, 23, 42];
export const CYAN: RGB = [14, 165, 233];
export const MUTED: RGB = [100, 116, 139];
export const LINE: RGB = [226, 232, 240];
export const PANEL: RGB = [248, 250, 252];

export type Doc = import("jspdf").jsPDF;
export const MARGIN = 12;
const LOGO_ALIAS = "robago-logo";

export async function newDoc(): Promise<Doc> {
    const { jsPDF } = await import("jspdf");
    return new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
}

export function put(doc: Doc, s: string, x: number, y: number, o: { size?: number; bold?: boolean; italic?: boolean; color?: RGB; align?: "left" | "right" | "center" } = {}) {
    doc.setFont("helvetica", o.bold ? "bold" : o.italic ? "italic" : "normal");
    doc.setFontSize(o.size ?? 9);
    doc.setTextColor(...(o.color ?? NAVY));
    doc.text(s, x, y, { align: o.align ?? "left" });
}

/** The full letterhead on page 1: logo on the left, document type and when/by whom it was issued on the right. Returns the next free y. */
export function letterhead(doc: Doc, o: { docType: string; lines: string[]; logo?: Logo | null }): number {
    const W = doc.internal.pageSize.getWidth();
    if (o.logo) doc.addImage(o.logo.dataUrl, "PNG", MARGIN, 7, 25, 25, LOGO_ALIAS);
    else put(doc, "ROBAGO", MARGIN, 20, { size: 22, bold: true }); // logo couldn't be loaded
    put(doc, o.docType, W - MARGIN, 15, { size: 15, bold: true, align: "right" });
    o.lines.filter(Boolean).forEach((s, i) => put(doc, s, W - MARGIN, 21.5 + i * 4.6, { color: MUTED, align: "right" }));
    doc.setFillColor(...CYAN);
    doc.rect(MARGIN, 35, W - 2 * MARGIN, 0.9, "F");
    return 43;
}

/** The small header repeated on the following pages. */
export function compactHeader(doc: Doc, o: { label: string; logo?: Logo | null }) {
    const W = doc.internal.pageSize.getWidth();
    if (o.logo) doc.addImage(o.logo.dataUrl, "PNG", MARGIN, 5, 10, 10, LOGO_ALIAS);
    if (!o.logo) put(doc, "ROBAGO", MARGIN, 10, { size: 10, bold: true });
    put(doc, o.label, W - MARGIN, 9.5, { size: 8.5, color: MUTED, align: "right" });
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.3);
    doc.line(MARGIN, 17, W - MARGIN, 17);
}

/** Every page: where it came from, and page x of y. */
export function footer(doc: Doc, ref: string) {
    const pages = doc.getNumberOfPages();
    const W = doc.internal.pageSize.getWidth();
    const H = doc.internal.pageSize.getHeight();
    for (let i = 1; i <= pages; i++) {
        doc.setPage(i);
        doc.setDrawColor(...LINE);
        doc.setLineWidth(0.3);
        doc.line(MARGIN, H - 11, W - MARGIN, H - 11);
        put(doc, `Robago · Computer-generated${ref ? ` · ${ref}` : ""}`, MARGIN, H - 6.5, { size: 7.5, color: MUTED });
        put(doc, `Page ${i} of ${pages}`, W - MARGIN, H - 6.5, { size: 7.5, color: MUTED, align: "right" });
    }
}

