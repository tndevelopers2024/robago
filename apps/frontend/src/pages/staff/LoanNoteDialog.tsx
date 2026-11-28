// src/pages/staff/LoanNoteDialog.tsx — a short note on one month's loan deduction ("Diwali advance, 3 more months").
import { useState } from "react";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

interface Props {
    open: boolean;
    title: string;
    description: string;
    initialNote: string;
    onSave: (note: string) => void;
    onOpenChange: (open: boolean) => void;
}

export default function LoanNoteDialog({ open, ...rest }: Props) {
    return (
        <Dialog open={open} onOpenChange={rest.onOpenChange}>
            {/* Remount each time it opens so the box always starts from the saved note. */}
            {open && <Body {...rest} />}
        </Dialog>
    );
}

function Body({ title, description, initialNote, onSave, onOpenChange }: Omit<Props, "open">) {
    const [note, setNote] = useState(initialNote);
    return (
        <DialogContent className="sm:max-w-md">
            <DialogHeader>
                <DialogTitle>{title}</DialogTitle>
                <DialogDescription>{description}</DialogDescription>
            </DialogHeader>
            <Textarea
                rows={4}
                autoFocus
                value={note}
                maxLength={500}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Medical loan — recover ₹2,000 every month"
            />
            <DialogFooter className="gap-2 sm:justify-end">
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                    Cancel
                </Button>
                <Button
                    type="button"
                    onClick={() => {
                        onSave(note.trim());
                        onOpenChange(false);
                    }}
                >
                    Save note
                </Button>
            </DialogFooter>
        </DialogContent>
    );
}
