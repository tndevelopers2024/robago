// src/pages/crm/SchoolFormDialog.tsx — add a school (optionally together with the visit you just made), or edit its details.
import { useState, type FormEvent } from "react";
import { LocateFixed, User, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { DEFAULT_STATE, districtsOf, SOUTH_STATES, type SchoolBoard, type SchoolDTO, type SouthState } from "@robago/shared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { getErrorMessage, getFieldErrors } from "@/lib/errors";
import { crmActions, useSchoolDetail } from "@/lib/crm/store";
import { BOARDS } from "@/lib/crm/meta";
import { cn } from "@/lib/utils";
import VisitFields, { emptyVisit, Field, toVisitInput, type VisitForm } from "./VisitFields";

interface Props {
    open: boolean;
    /** null = add a new school. */
    schoolId: string | null;
    /** Pre-fill the state and district (e.g. the ones currently selected). */
    defaultState?: SouthState;
    defaultDistrict?: string;
    onOpenChange: (o: boolean) => void;
}

export default function SchoolFormDialog({ open, schoolId, defaultState, defaultDistrict, onOpenChange }: Props) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            {open && (
                <Body
                    key={schoolId ?? "new"}
                    schoolId={schoolId}
                    defaultState={defaultState ?? DEFAULT_STATE}
                    defaultDistrict={defaultDistrict ?? ""}
                    onOpenChange={onOpenChange}
                />
            )}
        </Dialog>
    );
}

/** "11.6643, 78.1460" (or with spaces / a semicolon) → numbers, or null if it isn't a usable pair. */
function parsePin(text: string): { lat: number; lng: number } | null {
    const m = text.trim().match(/^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/);
    if (!m) return null;
    const lat = Number(m[1]);
    const lng = Number(m[2]);
    return lat >= 5 && lat <= 21 && lng >= 72 && lng <= 86 ? { lat, lng } : null;
}

interface FormState {
    name: string;
    state: SouthState;
    district: string;
    place: string;
    board: SchoolBoard;
    students: string;
    correspondent: string;
    title: string;
    email: string;
    phone: string;
    contact2Name: string;
    contact2Title: string;
    contact2Email: string;
    phone2: string;
    reference: string;
    address: string;
    /** "lat, lng" — optional exact map position. */
    pin: string;
}
const fromSchool = (s: SchoolDTO): FormState => ({
    name: s.name,
    state: s.state,
    district: s.district,
    place: s.place,
    board: s.board,
    students: s.studentCount === null ? "" : String(s.studentCount),
    correspondent: s.correspondent,
    title: s.title ?? "",
    email: s.email ?? "",
    phone: s.phone,
    contact2Name: s.contact2Name ?? "",
    contact2Title: s.contact2Title ?? "",
    contact2Email: s.contact2Email ?? "",
    phone2: s.phone2,
    reference: s.reference,
    address: s.address,
    pin: s.lat !== null && s.lng !== null ? `${s.lat}, ${s.lng}` : "",
});

function Body({
    schoolId,
    defaultState,
    defaultDistrict,
    onOpenChange,
}: {
    schoolId: string | null;
    defaultState: SouthState;
    defaultDistrict: string;
    onOpenChange: (o: boolean) => void;
}) {
    const detail = useSchoolDetail(schoolId);
    if (schoolId && !detail.data) return null;
    return (
        <Form
            existing={detail.data?.school ?? null}
            defaultState={defaultState}
            defaultDistrict={defaultDistrict}
            onOpenChange={onOpenChange}
        />
    );
}

function Form({
    existing,
    defaultState,
    defaultDistrict,
    onOpenChange,
}: {
    existing: SchoolDTO | null;
    defaultState: SouthState;
    defaultDistrict: string;
    onOpenChange: (o: boolean) => void;
}) {
    const [form, setForm] = useState<FormState>(
        existing
            ? fromSchool(existing)
            : {
                  name: "",
                  state: defaultState,
                  district: defaultDistrict,
                  place: "",
                  board: "cbse",
                  students: "",
                  correspondent: "",
                  title: "",
                  email: "",
                  phone: "",
                  contact2Name: "",
                  contact2Title: "",
                  contact2Email: "",
                  phone2: "",
                  reference: "",
                  address: "",
                  pin: "",
              },
    );
    const [visited, setVisited] = useState(false);
    const [visit, setVisit] = useState<VisitForm>(emptyVisit);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [message, setMessage] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));
    // Only real districts of the chosen state. A school saved earlier under some other spelling keeps showing as it was.
    const stateDistricts = districtsOf(form.state);
    const districtOptions =
        form.district && !stateDistricts.some((d) => d.toLowerCase() === form.district.toLowerCase())
            ? [form.district, ...stateDistricts]
            : stateDistricts;
    const pickState = (state: SouthState) =>
        setForm((f) => ({
            ...f,
            state,
            district: districtsOf(state).some((d) => d === f.district) ? f.district : "",
        }));

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const next: Record<string, string> = {};
        if (!form.name.trim()) next.name = "School name is required";
        if (!form.district.trim()) next.district = "Pick the district";
        if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
            next.email = "Enter a valid email address";
        }
        if (form.contact2Email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.contact2Email.trim())) {
            next.contact2Email = "Enter a valid email address";
        }
        const pin = parsePin(form.pin);
        if (form.pin.trim() && !pin) next.pin = "Use two numbers like 11.6643, 78.1460 (somewhere in South India)";
        if (Object.keys(next).length) return setErrors(next);

        const digits = form.students.replace(/[^\d]/g, "");
        const base = {
            name: form.name.trim(),
            state: form.state,
            district: form.district.trim(),
            place: form.place.trim(),
            board: form.board,
            studentCount: digits ? Number(digits) : null,
            studentNote: existing && digits === String(existing.studentCount ?? "") ? existing.studentNote : "",
            correspondent: form.correspondent.trim(),
            title: form.title.trim(),
            email: form.email.trim(),
            phone: form.phone.trim(),
            contact2Name: form.contact2Name.trim(),
            contact2Title: form.contact2Title.trim(),
            contact2Email: form.contact2Email.trim(),
            phone2: form.phone2.trim(),
            reference: form.reference.trim(),
            address: form.address.trim(),
            lat: pin?.lat ?? null,
            lng: pin?.lng ?? null,
        };
        setSaving(true);
        setErrors({});
        setMessage(null);
        try {
            if (existing)
                await crmActions.updateSchool(existing.id, { ...base, expectedUpdatedAt: existing.updatedAt });
            else await crmActions.createSchool({ ...base, notes: "", ...(visited ? { visit: toVisitInput(visit) } : {}) });
            toast.success(existing ? "School updated" : visited ? "School and visit saved" : "School added");
            onOpenChange(false);
        } catch (err) {
            setErrors(getFieldErrors(err) ?? {});
            setMessage(getErrorMessage(err, "Couldn't save. Please try again."));
        } finally {
            setSaving(false);
        }
    };

    return (
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
            <DialogHeader>
                <DialogTitle>{existing ? `Edit ${existing.name}` : "Add a school"}</DialogTitle>
                <DialogDescription>
                    {existing
                        ? "Correct the details. Visits are logged separately, from the school's page."
                        : "Add a school you visited, or one you plan to visit."}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={submit} className="space-y-5">
                <div className="grid gap-3 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                        <Field label="School name" error={errors.name}>
                            <Input
                                value={form.name}
                                onChange={(e) => set("name", e.target.value)}
                                placeholder="School name"
                                autoFocus={!existing}
                            />
                        </Field>
                    </div>
                    <Field label="State">
                        <select
                            value={form.state}
                            onChange={(e) => pickState(e.target.value as SouthState)}
                            className="border-input h-9 w-full rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                        >
                            {SOUTH_STATES.map((s) => (
                                <option key={s} value={s}>
                                    {s}
                                </option>
                            ))}
                        </select>
                    </Field>
                    <Field label="District" error={errors.district}>
                        <select
                            value={form.district}
                            onChange={(e) => set("district", e.target.value)}
                            className="border-input h-9 w-full rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                        >
                            <option value="">Select a district…</option>
                            {districtOptions.map((d) => (
                                <option key={d} value={d}>
                                    {d}
                                </option>
                            ))}
                        </select>
                    </Field>
                    <Field label="Town / area" error={errors.place}>
                        <Input
                            value={form.place}
                            onChange={(e) => set("place", e.target.value)}
                            placeholder="Town / area"
                        />
                    </Field>
                    <Field label="Board">
                        <select
                            value={form.board}
                            onChange={(e) => set("board", e.target.value as SchoolBoard)}
                            className="border-input h-9 w-full rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                        >
                            {BOARDS.map((b) => (
                                <option key={b.id} value={b.id}>
                                    {b.label}
                                </option>
                            ))}
                        </select>
                    </Field>
                    <Field label="Number of students">
                        <Input
                            inputMode="numeric"
                            value={form.students}
                            onChange={(e) => set("students", e.target.value)}
                            placeholder="e.g. 1500"
                        />
                    </Field>
                    <Field label="Reference (who introduced us)">
                        <Input value={form.reference} onChange={(e) => set("reference", e.target.value)} />
                    </Field>

                    {/* ---- Primary contact ---- */}
                    <div className="space-y-3 rounded-2xl border border-primary/25 bg-primary/5 p-4 sm:col-span-2">
                        <div className="flex items-center gap-2 text-sm font-semibold text-primary">
                            <span className="grid size-6 place-items-center rounded-lg bg-primary/15">
                                <User className="size-3.5" />
                            </span>
                            Primary contact
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field label="Name">
                                <Input
                                    className="bg-background"
                                    value={form.correspondent}
                                    onChange={(e) => set("correspondent", e.target.value)}
                                    placeholder="Name"
                                />
                            </Field>
                            <Field label="Position" error={errors.title}>
                                <Input
                                    className="bg-background"
                                    value={form.title}
                                    onChange={(e) => set("title", e.target.value)}
                                    placeholder="Position"
                                />
                            </Field>
                            <Field label="Mobile">
                                <Input
                                    className="bg-background"
                                    type="tel"
                                    value={form.phone}
                                    onChange={(e) => set("phone", e.target.value)}
                                    placeholder="Mobile"
                                />
                            </Field>
                            <Field label="Email" error={errors.email}>
                                <Input
                                    className="bg-background"
                                    type="email"
                                    value={form.email}
                                    onChange={(e) => set("email", e.target.value)}
                                    placeholder="Email"
                                />
                            </Field>
                        </div>
                    </div>

                    {/* ---- Secondary contact ---- */}
                    <div className="space-y-3 rounded-2xl border border-amber-500/30 bg-amber-50/70 p-4 sm:col-span-2">
                        <div className="flex items-center gap-2 text-sm font-semibold text-amber-800">
                            <span className="grid size-6 place-items-center rounded-lg bg-amber-500/15">
                                <UserPlus className="size-3.5" />
                            </span>
                            Secondary contact
                            <span className="text-xs font-normal text-amber-700/80">(optional)</span>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field label="Name" error={errors.contact2Name}>
                                <Input
                                    className="bg-background"
                                    value={form.contact2Name}
                                    onChange={(e) => set("contact2Name", e.target.value)}
                                    placeholder="Name"
                                />
                            </Field>
                            <Field label="Position" error={errors.contact2Title}>
                                <Input
                                    className="bg-background"
                                    value={form.contact2Title}
                                    onChange={(e) => set("contact2Title", e.target.value)}
                                    placeholder="Position"
                                />
                            </Field>
                            <Field label="Mobile">
                                <Input
                                    className="bg-background"
                                    type="tel"
                                    value={form.phone2}
                                    onChange={(e) => set("phone2", e.target.value)}
                                    placeholder="Mobile"
                                />
                            </Field>
                            <Field label="Email" error={errors.contact2Email}>
                                <Input
                                    className="bg-background"
                                    type="email"
                                    value={form.contact2Email}
                                    onChange={(e) => set("contact2Email", e.target.value)}
                                    placeholder="Email"
                                />
                            </Field>
                        </div>
                    </div>
                    <div className="sm:col-span-2">
                        <Field
                            label="Address (optional)"
                            hint="With the address, the map button finds the exact school instead of guessing from its name."
                        >
                            <Input
                                value={form.address}
                                onChange={(e) => set("address", e.target.value)}
                                placeholder="Street, area, pincode"
                            />
                        </Field>
                    </div>
                    <div className="sm:col-span-2">
                        <Field
                            label="Exact map position (optional)"
                            error={errors.pin}
                            hint="Without it the school is shown at its town's centre. Paste the numbers from Google Maps, or press the button while you are at the school."
                        >
                            <div className="flex gap-2">
                                <Input
                                    value={form.pin}
                                    onChange={(e) => set("pin", e.target.value)}
                                    placeholder="e.g. 11.6643, 78.1460"
                                    inputMode="decimal"
                                />
                                <Button
                                    type="button"
                                    variant="outline"
                                    className="shrink-0 gap-1.5"
                                    onClick={() => {
                                        if (!navigator.geolocation)
                                            return toast.error("This device can't share its location.");
                                        navigator.geolocation.getCurrentPosition(
                                            (pos) =>
                                                set(
                                                    "pin",
                                                    `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`,
                                                ),
                                            () =>
                                                toast.error(
                                                    "Couldn't get your location. Allow location access and try again.",
                                                ),
                                            { enableHighAccuracy: true, timeout: 10000 },
                                        );
                                    }}
                                >
                                    <LocateFixed className="size-4" /> I'm here now
                                </Button>
                            </div>
                        </Field>
                    </div>
                </div>

                {!existing && (
                    <div
                        className={cn(
                            "rounded-2xl border p-4 transition-colors",
                            visited && "border-primary/30 bg-primary/5",
                        )}
                    >
                        <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium">
                            <input
                                type="checkbox"
                                className="size-4 accent-[var(--primary)]"
                                checked={visited}
                                onChange={(e) => setVisited(e.target.checked)}
                            />
                            I have already visited this school — record the meeting now
                        </label>
                        {visited && (
                            <div className="mt-4">
                                <VisitFields value={visit} onChange={setVisit} errors={errors} />
                            </div>
                        )}
                    </div>
                )}

                {message && (
                    <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
                        {message}
                    </p>
                )}
                <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                        Cancel
                    </Button>
                    <Button type="submit" disabled={saving}>
                        {saving ? "Saving…" : existing ? "Save changes" : "Add school"}
                    </Button>
                </div>
            </form>
        </DialogContent>
    );
}
