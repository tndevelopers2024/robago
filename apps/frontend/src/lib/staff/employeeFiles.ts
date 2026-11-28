// src/lib/staff/employeeFiles.ts — loading an employee's uploaded photo / Aadhaar for display.
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { EmployeeFileKind } from "@robago/shared";
import * as staffApi from "@/api/staff";

/** An object URL for a Blob, released when the Blob changes or the component unmounts. */
export function useBlobUrl(blob: Blob | null | undefined): string | null {
    const [url, setUrl] = useState<string | null>(null);
    useEffect(() => {
        if (!blob) {
            setUrl(null);
            return;
        }
        const next = URL.createObjectURL(blob);
        setUrl(next);
        return () => URL.revokeObjectURL(next);
    }, [blob]);
    return url;
}

/** Fetch a stored document as a Blob. `version` 0 = nothing uploaded, so no request is made. */
export function useEmployeeFileBlob(id: string, kind: EmployeeFileKind, version: number) {
    return useQuery({
        // The version is in the key, so a replaced file is fetched fresh and an unchanged one never refetches.
        queryKey: ["staff", "file", id, kind, version],
        queryFn: () => staffApi.getEmployeeFile(id, kind),
        enabled: version > 0,
        staleTime: Infinity,
        gcTime: 30 * 60 * 1000,
    });
}

export function useEmployeeFileUrl(id: string, kind: EmployeeFileKind, version: number): string | null {
    const { data } = useEmployeeFileBlob(id, kind, version);
    return useBlobUrl(data);
}

/** Open a stored document in a new tab (images and PDFs both render natively). */
export async function openEmployeeFile(id: string, kind: EmployeeFileKind): Promise<void> {
    // Open the tab synchronously (inside the click) so pop-up blockers allow it, then point it at the file.
    const tab = window.open("", "_blank");
    try {
        const blob = await staffApi.getEmployeeFile(id, kind);
        const url = URL.createObjectURL(blob);
        if (tab) tab.location.href = url;
        else window.location.href = url;
        setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);
    } catch (err) {
        tab?.close();
        throw err;
    }
}

/** What the user chose in the form, applied only when they press Save. */
export interface DocumentChange {
    /** A new file ready to upload (already shrunk if it is an image). */
    file: Blob | null;
    fileName: string;
    /** Remove the file that is currently stored. */
    remove: boolean;
}

export const NO_DOCUMENT_CHANGE: DocumentChange = { file: null, fileName: "", remove: false };
