// src/pages/staff/EmployeeDocumentField.tsx — pick / preview / replace / remove one employee document
// (passport photo or Aadhaar card) inside the employee form.
import { useRef, useState } from "react";
import { Eye, FileText, ImagePlus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { EMPLOYEE_FILE_RULES, type EmployeeFileKind } from "@robago/shared";
import { Button } from "@/components/ui/button";
import { compressImage } from "@/lib/staff/imageUtils";
import { openEmployeeFile, useBlobUrl, useEmployeeFileUrl, type DocumentChange } from "@/lib/staff/employeeFiles";
import { getErrorMessage } from "@/lib/errors";
import type { Employee } from "@/lib/staff/types";
import { cn } from "@/lib/utils";

const IMAGE_SETTINGS: Record<EmployeeFileKind, { maxDim: number; quality: number }> = {
    photo: { maxDim: 600, quality: 0.85 },
    aadhaar: { maxDim: 1600, quality: 0.8 },
};

interface Props {
    kind: EmployeeFileKind;
    label: string;
    hint: string;
    /** The employee being edited (undefined when adding a new one). */
    employee?: Employee;
    value: DocumentChange;
    onChange: (next: DocumentChange) => void;
}

export default function EmployeeDocumentField({ kind, label, hint, employee, value, onChange }: Props) {
    const inputRef = useRef<HTMLInputElement>(null);
    const [busy, setBusy] = useState(false);
    const rules = EMPLOYEE_FILE_RULES[kind];

    const storedVersion = kind === "photo" ? (employee?.photoVersion ?? 0) : (employee?.aadhaarFileVersion ?? 0);
    const storedType = kind === "photo" ? "image/jpeg" : (employee?.aadhaarFileType ?? "");
    const hasStored = storedVersion > 0 && !value.remove;

    const storedUrl = useEmployeeFileUrl(employee?.id ?? "", kind, hasStored && !value.file ? storedVersion : 0);
    const pickedUrl = useBlobUrl(value.file);
    const previewUrl = value.file ? pickedUrl : storedUrl;
    const isPdf = value.file ? value.file.type === "application/pdf" : storedType === "application/pdf";
    const hasAny = Boolean(value.file) || hasStored;

    const pick = async (file: File | undefined) => {
        if (!file) return;
        setBusy(true);
        try {
            let out: Blob = file;
            if (file.type === "application/pdf") {
                if (kind === "photo") throw new Error("The photo must be an image, not a PDF.");
            } else if (file.type.startsWith("image/")) {
                out = await compressImage(file, IMAGE_SETTINGS[kind].maxDim, IMAGE_SETTINGS[kind].quality);
            } else {
                throw new Error(kind === "photo" ? "Please choose an image file." : "Please choose an image or a PDF.");
            }
            if (out.size > rules.maxBytes) {
                throw new Error(`That file is too large (max ${Math.round(rules.maxBytes / 1024 / 1024)} MB).`);
            }
            onChange({ file: out, fileName: file.name, remove: false });
        } catch (err) {
            toast.error(getErrorMessage(err, "Couldn't use that file."));
        } finally {
            setBusy(false);
            if (inputRef.current) inputRef.current.value = ""; // allow picking the same file again
        }
    };

    const view = () =>
        employee &&
        openEmployeeFile(employee.id, kind).catch((err) => toast.error(getErrorMessage(err, "Couldn't open the file.")));

    return (
        <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">{label}</span>
            <div className="flex items-center gap-3 rounded-xl border p-3">
                <div
                    className={cn(
                        "grid shrink-0 place-items-center overflow-hidden rounded-lg border bg-muted/40 text-muted-foreground",
                        kind === "photo" ? "size-20" : "h-20 w-28",
                    )}
                >
                    {hasAny && isPdf ? (
                        <FileText className="size-8" />
                    ) : hasAny && previewUrl ? (
                        <img src={previewUrl} alt={label} className="size-full object-cover" />
                    ) : (
                        <ImagePlus className="size-7 opacity-60" />
                    )}
                </div>
                <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                        {value.file ? value.fileName || "New file" : hasStored ? "Uploaded" : "Not added yet"}
                    </p>
                    <p className="text-xs text-muted-foreground">{hint}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                        <input
                            ref={inputRef}
                            type="file"
                            accept={rules.mimeTypes.join(",")}
                            className="sr-only"
                            tabIndex={-1}
                            onChange={(e) => void pick(e.target.files?.[0])}
                        />
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="gap-1.5"
                            disabled={busy}
                            onClick={() => inputRef.current?.click()}
                        >
                            <Upload className="size-3.5" />
                            {busy ? "Preparing…" : hasAny ? "Replace" : "Upload"}
                        </Button>
                        {hasStored && !value.file && (
                            <Button type="button" size="sm" variant="ghost" className="gap-1.5" onClick={view}>
                                <Eye className="size-3.5" /> View
                            </Button>
                        )}
                        {hasAny && (
                            <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="gap-1.5 text-destructive hover:text-destructive"
                                onClick={() => onChange({ file: null, fileName: "", remove: storedVersion > 0 })}
                            >
                                <Trash2 className="size-3.5" /> Remove
                            </Button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
