// src/pages/crm/SchoolDrawer.tsx — everything about one school in a big pop-up, one topic per tab: how the last meeting
// went, the orders and their payments, every visit, and the schools / districts nearby. (Still called "Drawer" so the
// page that opens it didn't need to change; it is no longer a side panel.)
import { useState } from "react";
import { Popover } from "radix-ui";
import {
    Archive,
    ArchiveRestore,
    CalendarClock,
    ClipboardList,
    Compass,
    History,
    MapPin,
    MapPinned,
    MessageCircle,
    MoreHorizontal,
    Navigation,
    NotebookPen,
    Pencil,
    Phone,
    Plus,
    ReceiptIndianRupee,
    Route,
    Trash2,
    Users,
} from "lucide-react";
import { toast } from "sonner";
import { Permission, type SchoolDTO, type SchoolOrderDTO, type VisitDTO } from "@robago/shared";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";
import { DetailDialog, DetailTabs, type DetailTab } from "@/components/shared/DetailDialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { getErrorMessage } from "@/lib/errors";
import { ago, money, niceDate, todayIso } from "@/lib/accounts/format";
import { kmText } from "@/lib/crm/geo";
import { directionsUrl, mapsHint, mapsUrl } from "@/lib/crm/maps";
import { crmActions, useSchoolDetail, useSchools } from "@/lib/crm/store";
import { BOARD_LABEL, districtCounts, firstPhone, followUpDue, isProspect, nearbyProspects, phonesOf, STAGE, studentsText } from "@/lib/crm/meta";
import { followUpDue as payFollowUpDue, orderTotals } from "@/lib/crm/payments";
import { cn } from "@/lib/utils";
import { ActorChip } from "@/pages/accounts/accountsUi";
import { StageChip } from "./crmUi";
import OrderPayments from "./OrderPayments";
import { NearbyDistricts } from "./RoutePlanner";
import { EditVisitDialog } from "./VisitDialog";

interface Props {
    schoolId: string | null;
    /** Which tab to open on (e.g. "orders" when arriving from the Payments screen). */
    initialTab?: string;
    onClose: () => void;
    onLogVisit: (id: string) => void;
    onEdit: (id: string) => void;
    onOpen: (id: string) => void;
    onPlan: (id: string) => void;
    onPickDistrict: (district: string) => void;
    onAdd: () => void;
}

export default function SchoolDrawer({ schoolId, initialTab, onClose, onLogVisit, onEdit, onOpen, onPlan, onPickDistrict, onAdd }: Props) {
    const q = useSchoolDetail(schoolId);
    return (
        <DetailDialog open={Boolean(schoolId)} onClose={onClose} title={q.data?.school.name ?? "School"} description="School details, orders and payments, visit history and nearby schools">
            {q.data ? (
                <Body
                    key={q.data.school.id}
                    school={q.data.school}
                    visits={q.data.visits}
                    orders={q.data.orders}
                    initialTab={initialTab}
                    onLogVisit={onLogVisit}
                    onEdit={onEdit}
                    onOpen={onOpen}
                    onPlan={onPlan}
                    onPickDistrict={onPickDistrict}
                    onAdd={onAdd}
                />
            ) : (
                <div className="space-y-4 p-6">
                    <Skeleton className="h-28 w-full rounded-2xl" />
                    <Skeleton className="h-64 w-full rounded-2xl" />
                </div>
            )}
        </DetailDialog>
    );
}

function Body({
    school,
    visits,
    orders,
    initialTab,
    onLogVisit,
    onEdit,
    onOpen,
    onPlan,
    onPickDistrict,
    onAdd,
}: {
    school: SchoolDTO;
    visits: VisitDTO[];
    orders: SchoolOrderDTO[];
    initialTab?: string;
    onLogVisit: Props["onLogVisit"];
    onEdit: Props["onEdit"];
    onOpen: Props["onOpen"];
    onPlan: Props["onPlan"];
    onPickDistrict: Props["onPickDistrict"];
    onAdd: Props["onAdd"];
}) {
    const { data: all = [] } = useSchools();
    const [editingVisit, setEditingVisit] = useState<VisitDTO | null>(null);
    const [editingNotes, setEditingNotes] = useState(false);
    const [notesDraft, setNotesDraft] = useState("");
    const [actionDraft, setActionDraft] = useState("");
    const [savingNotes, setSavingNotes] = useState(false);

    const latestVisit = visits[0] ?? null;
    const combinedNotes = [school.status, school.notes && school.notes !== school.status ? school.notes : ""]
        .filter(Boolean)
        .join("\n\n");

    const startNotesEdit = () => {
        setNotesDraft(combinedNotes);
        setActionDraft(school.actionToTake);
        setEditingNotes(true);
    };

    const saveNotes = async () => {
        setSavingNotes(true);
        try {
            const outcome = notesDraft.trim();
            const actionToTake = actionDraft.trim();
            if (latestVisit) {
                await crmActions.updateVisit(latestVisit.id, { outcome, actionToTake });
                if (school.notes) await crmActions.updateSchool(school.id, { notes: "" });
            } else {
                await crmActions.updateSchool(school.id, { notes: outcome, actionToTake });
            }
            toast.success("Saved");
            setEditingNotes(false);
        } catch (err) {
            toast.error(getErrorMessage(err, "Couldn't save changes."));
        } finally {
            setSavingNotes(false);
        }
    };
    const nearby = nearbyProspects(all, school, 15);
    const counts = districtCounts(all);
    const prospect = isProspect(school);
    const phone = firstPhone(phonesOf(school).join(", "));
    const totals = orderTotals(orders);
    const today = todayIso();
    const payAlert = orders.some((o) => o.status !== "cancelled" && o.balance > 0 && payFollowUpDue(o, today));
    const prospectsHere = all.filter((s) => isProspect(s) && s.district === school.district && s.id !== school.id).length;

    const toggleArchive = async () => {
        try {
            await crmActions.updateSchool(school.id, { active: !school.active });
            toast.success(school.active ? `Hidden ${school.name}` : `Restored ${school.name}`);
        } catch (err) {
            toast.error(getErrorMessage(err, "Couldn't update."));
        }
    };

    const primaryContact: [string, string][] = [
        ["Name", school.correspondent],
        ["Position", school.title],
        ["Mobile", school.phone],
        ["Email", school.email],
    ].filter((pair): pair is [string, string] => Boolean(pair[1]));

    const secondaryContact: [string, string][] = [
        ["Name", school.contact2Name],
        ["Position", school.contact2Title],
        ["Mobile", school.phone2],
        ["Email", school.contact2Email],
    ].filter((pair): pair is [string, string] => Boolean(pair[1]));

    const details: [string, string][] = [
        ["Address", school.address],
        ["Last met", school.metWith],
        ["Students", studentsText(school)],
        ["Reference", school.reference],
        ["Additional number", school.phone3],
    ].filter((pair): pair is [string, string] => Boolean(pair[1]));

    // ---- the header: who, where, how it stands, and the few things you do most ----
    const header = (
        <div className="relative overflow-hidden bg-sidebar px-5 pt-5 pb-4 text-white sm:px-6">
            <div className="pointer-events-none absolute -top-24 -right-10 size-64 rounded-full bg-brand/30 blur-3xl" />
            <div className="relative">
                <p className="flex flex-wrap items-center gap-2 pr-8 text-xs font-semibold tracking-wide text-white/60 uppercase">
                    <MapPin className="size-3.5" />
                    {school.place && school.place !== school.district ? `${school.place}, ${school.district}` : school.district}
                    {school.state !== "Tamil Nadu" && <span>· {school.state}</span>}
                    <span className="rounded-full bg-white/10 px-2 py-0.5 normal-case">{BOARD_LABEL[school.board]}</span>
                    {!school.active && <span className="rounded-full bg-destructive/40 px-2 py-0.5 normal-case">Hidden</span>}
                </p>
                <h2 className="font-heading mt-1 truncate pr-8 text-2xl font-semibold text-white">{school.name}</h2>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-white/75">
                    <StageChip stage={school.stage} onDark />
                    {studentsText(school) && (
                        <span className="flex items-center gap-1.5">
                            <Users className="size-4" /> {studentsText(school)} students
                        </span>
                    )}
                    {school.visitCount > 0 && (
                        <span>
                            {school.visitCount} visit{school.visitCount === 1 ? "" : "s"} · last {niceDate(school.lastVisitDate)}
                        </span>
                    )}
                    {orders.length > 0 && (
                        <span className={cn("font-medium", totals.pending > 0 ? "text-amber-300" : "text-emerald-300")}>
                            {totals.pending > 0 ? `${money(totals.pending)} pending` : "All paid"}
                        </span>
                    )}
                </div>
                <div className="mt-3.5 flex flex-wrap items-center gap-2">
                    <Button size="sm" onClick={() => onLogVisit(school.id)} className="gap-1.5 bg-brand text-sidebar hover:bg-brand/90">
                        <NotebookPen className="size-4" /> {prospect ? "Log first visit" : "Log a visit"}
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => onEdit(school.id)} className="gap-1.5">
                        <Pencil className="size-4" /> Edit
                    </Button>
                    {phone && (
                        <>
                            <Button size="sm" variant="secondary" asChild className="gap-1.5">
                                <a href={`tel:+91${phone.slice(-10)}`}>
                                    <Phone className="size-4" /> Call
                                </a>
                            </Button>
                            <Button size="sm" variant="secondary" asChild className="gap-1.5">
                                <a href={`https://wa.me/91${phone.slice(-10)}`} target="_blank" rel="noreferrer">
                                    <MessageCircle className="size-4" /> WhatsApp
                                </a>
                            </Button>
                        </>
                    )}
                    {/* The rest live in one tidy menu instead of a wall of buttons. */}
                    <Popover.Root>
                        <Popover.Trigger asChild>
                            <Button size="sm" variant="secondary" className="gap-1.5" aria-label="More actions">
                                <MoreHorizontal className="size-4" /> More
                            </Button>
                        </Popover.Trigger>
                        <Popover.Portal>
                            <Popover.Content align="start" sideOffset={6} className="z-[70] w-56 rounded-2xl border bg-popover p-2 text-popover-foreground shadow-xl">
                                <MenuLink onClick={() => onPlan(school.id)} icon={Route}>Plan stop here</MenuLink>
                                <MenuLink href={mapsUrl(school)} icon={MapPinned} title={mapsHint(school)}>View on map</MenuLink>
                                <MenuLink href={directionsUrl(school)} icon={Navigation}>Directions</MenuLink>
                                <div className="my-1 border-t" />
                                <MenuLink onClick={toggleArchive} icon={school.active ? Archive : ArchiveRestore}>{school.active ? "Hide this school" : "Restore this school"}</MenuLink>
                            </Popover.Content>
                        </Popover.Portal>
                    </Popover.Root>
                </div>
            </div>
        </div>
    );

    // ---- one tab per topic ----
    const tabs: DetailTab[] = [
        {
            id: "overview",
            label: "Overview",
            icon: ClipboardList,
            content: (
                <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
                    <div className="space-y-4">
                        <section className="rounded-2xl border bg-card p-4 shadow-xs">
                            <div className="mb-3 flex items-center justify-between gap-2">
                                <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                                    {prospect ? "Notes & next steps" : "Meeting details"}
                                </p>
                                {!editingNotes && (
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                                        onClick={startNotesEdit}
                                    >
                                        <Pencil className="size-3.5" /> Edit
                                    </Button>
                                )}
                            </div>
                            {editingNotes ? (
                                <div className="space-y-3">
                                    <label className="block space-y-1.5">
                                        <span className="text-xs font-semibold text-foreground">Meeting output / Notes</span>
                                        <Textarea
                                            value={notesDraft}
                                            onChange={(e) => setNotesDraft(e.target.value)}
                                            placeholder="Meeting summary, key points, notes…"
                                            rows={4}
                                            autoFocus
                                        />
                                    </label>
                                    <label className="block space-y-1.5">
                                        <span className="text-xs font-semibold text-foreground">Action to take</span>
                                        <Textarea
                                            value={actionDraft}
                                            onChange={(e) => setActionDraft(e.target.value)}
                                            placeholder="Next steps, follow-up call, send quote…"
                                            rows={2}
                                        />
                                    </label>
                                    <div className="flex justify-end gap-2">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => setEditingNotes(false)}
                                            disabled={savingNotes}
                                        >
                                            Cancel
                                        </Button>
                                        <Button type="button" size="sm" onClick={saveNotes} disabled={savingNotes}>
                                            {savingNotes ? "Saving…" : "Save"}
                                        </Button>
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    <div>
                                        <p className="text-xs font-semibold text-muted-foreground">Meeting output / Notes</p>
                                        {combinedNotes ? (
                                            <p className="mt-1 text-sm leading-relaxed whitespace-pre-wrap">{combinedNotes}</p>
                                        ) : (
                                            <p className="mt-1 text-sm text-muted-foreground">
                                                {prospect ? "Not visited yet." : "No meeting notes recorded."}
                                            </p>
                                        )}
                                    </div>
                                    <div className="border-t pt-3">
                                        <p className="text-xs font-semibold text-muted-foreground">Action to take</p>
                                        {school.actionToTake ? (
                                            <p className="mt-1 text-sm leading-relaxed whitespace-pre-wrap">{school.actionToTake}</p>
                                        ) : (
                                            <p className="mt-1 text-sm text-muted-foreground">No action noted yet.</p>
                                        )}
                                        {school.nextFollowUp && (
                                            <p className={cn("mt-2.5 flex items-center gap-1.5 text-sm font-medium", followUpDue(school) ? "text-destructive" : "text-muted-foreground")}>
                                                <CalendarClock className="size-4" />
                                                {followUpDue(school) ? "Follow-up due since " : "Follow up on "}
                                                {niceDate(school.nextFollowUp)}
                                            </p>
                                        )}
                                    </div>
                                </div>
                            )}
                        </section>
                    </div>
                    <div className="space-y-3">
                        {primaryContact.length > 0 && (
                            <div className="rounded-2xl border border-primary/25 bg-primary/5 p-4 text-sm shadow-xs">
                                <p className="mb-2.5 text-xs font-semibold tracking-wide text-primary uppercase">Primary contact</p>
                                <dl className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
                                    {primaryContact.map(([k, v]) => (
                                        <div key={k}>
                                            <dt className="text-xs font-medium text-muted-foreground">{k}</dt>
                                            <dd className="mt-0.5 break-words">{v}</dd>
                                        </div>
                                    ))}
                                </dl>
                            </div>
                        )}
                        {secondaryContact.length > 0 && (
                            <div className="rounded-2xl border border-amber-500/30 bg-amber-50/70 p-4 text-sm shadow-xs">
                                <p className="mb-2.5 text-xs font-semibold tracking-wide text-amber-800 uppercase">Secondary contact</p>
                                <dl className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
                                    {secondaryContact.map(([k, v]) => (
                                        <div key={k}>
                                            <dt className="text-xs font-medium text-muted-foreground">{k}</dt>
                                            <dd className="mt-0.5 break-words">{v}</dd>
                                        </div>
                                    ))}
                                </dl>
                            </div>
                        )}
                        {details.length > 0 && (
                            <dl className="grid content-start gap-x-6 gap-y-3 rounded-2xl border bg-card p-4 text-sm shadow-xs sm:grid-cols-2">
                                {details.map(([k, v]) => (
                                    <div key={k} className={cn(k === "Address" && "sm:col-span-2")}>
                                        <dt className="text-xs font-medium text-muted-foreground">{k}</dt>
                                        <dd className="mt-0.5 break-words">{v}</dd>
                                    </div>
                                ))}
                            </dl>
                        )}
                        {primaryContact.length === 0 && secondaryContact.length === 0 && details.length === 0 && (
                            <div className="rounded-2xl border bg-card p-4 text-sm text-muted-foreground shadow-xs">
                                No contact details saved yet. Use Edit to add them.
                            </div>
                        )}
                    </div>
                </div>
            ),
        },
        ...(!prospect || orders.length > 0
            ? [
                  {
                      id: "orders",
                      label: "Orders & payments",
                      icon: ReceiptIndianRupee,
                      badge: orders.length || undefined,
                      alert: payAlert,
                      content: <OrderPayments school={school} orders={orders} />,
                  } satisfies DetailTab,
              ]
            : []),
        ...(!prospect
            ? [
                  {
                      id: "visits",
                      label: "Visits",
                      icon: History,
                      badge: visits.length || undefined,
                      content: (
                          <ol className="relative mx-auto max-w-3xl space-y-3 border-l pl-5">
                              {visits.map((v) => (
                                  <li key={v.id} className="relative">
                                      <span className={cn("absolute top-1.5 -left-[25px] size-2.5 rounded-full ring-4 ring-muted/20", STAGE[v.stage].dot)} />
                                      <div className="rounded-xl border bg-card p-3.5 shadow-xs">
                                          <div className="flex items-start justify-between gap-2">
                                              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                                                  <b className="text-sm text-foreground">{niceDate(v.date)}</b>
                                                  <StageChip stage={v.stage} />
                                                  {v.metWith && <span>met {v.metWith}</span>}
                                              </p>
                                              <div className="flex shrink-0 items-center gap-1">
                                                  <Button
                                                      type="button"
                                                      variant="ghost"
                                                      size="sm"
                                                      className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                                                      onClick={() => setEditingVisit(v)}
                                                  >
                                                      <Pencil className="size-3.5" /> Edit
                                                  </Button>
                                                  <ConfirmDeleteDialog
                                                      permission={Permission.CrmManage}
                                                      title="Delete this visit log?"
                                                      description="This removes the visit from the timeline and updates the school's latest status from any remaining visits."
                                                      onConfirm={async () => {
                                                          try {
                                                              await crmActions.deleteVisit(v.id);
                                                              toast.success("Visit deleted");
                                                          } catch (err) {
                                                              toast.error(getErrorMessage(err, "Couldn't delete visit."));
                                                              throw err;
                                                          }
                                                      }}
                                                      trigger={
                                                          <Button
                                                              type="button"
                                                              variant="ghost"
                                                              size="sm"
                                                              className="h-7 gap-1 px-2 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                                                          >
                                                              <Trash2 className="size-3.5" /> Delete
                                                          </Button>
                                                      }
                                                  />
                                              </div>
                                          </div>
                                          {v.outcome && (
                                              <div className="mt-1.5">
                                                  {v.actionToTake && (
                                                      <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                                                          Meeting output / Notes
                                                      </p>
                                                  )}
                                                  <p className="text-sm leading-relaxed whitespace-pre-wrap">{v.outcome}</p>
                                              </div>
                                          )}
                                          {v.actionToTake && (
                                              <div className="mt-2 rounded-lg bg-muted/50 px-2.5 py-2">
                                                  <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                                                      Action to take
                                                  </p>
                                                  <p className="mt-0.5 text-sm leading-relaxed whitespace-pre-wrap">
                                                      {v.actionToTake}
                                                  </p>
                                              </div>
                                          )}
                                          <p className="mt-2 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                                              logged by <ActorChip actor={v.by} at={v.createdAt} /> · {ago(v.createdAt)}
                                              {v.nextFollowUp && <span>· follow up {niceDate(v.nextFollowUp)}</span>}
                                          </p>
                                      </div>
                                  </li>
                              ))}
                          </ol>
                      ),
                  } satisfies DetailTab,
              ]
            : []),
        {
            id: "nearby",
            label: "Nearby",
            icon: Compass,
            badge: prospectsHere || undefined,
            content: (
                <div className="space-y-6">
                    <section>
                        <div className="mb-2 flex items-baseline justify-between gap-2">
                            <h3 className="text-sm font-semibold">Also in {school.district} — not approached yet</h3>
                            <span className="text-xs text-muted-foreground">{prospectsHere} schools</span>
                        </div>
                        {nearby.length === 0 ? (
                            <p className="rounded-2xl border border-dashed bg-card px-4 py-5 text-center text-sm text-muted-foreground">
                                No other schools listed for {school.district} yet. Use “Add school” to add the ones you hear about.
                            </p>
                        ) : (
                            <ul className="grid gap-2 md:grid-cols-2">
                                {nearby.map(({ school: n, km }) => (
                                    <li key={n.id} className="flex items-center gap-3 rounded-xl border bg-card px-3.5 py-2.5 shadow-xs">
                                        <button type="button" onClick={() => onOpen(n.id)} className="min-w-0 flex-1 text-left">
                                            <span className="block truncate text-sm font-medium">{n.name}</span>
                                            <span className="block truncate text-xs text-muted-foreground">
                                                {[n.place, BOARD_LABEL[n.board]].filter(Boolean).join(" · ")}
                                                {n.place === school.place && n.place ? " · same town" : ""}
                                            </span>
                                        </button>
                                        {km !== null && <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary tabular-nums">≈ {kmText(km)}</span>}
                                        <Button size="sm" variant="outline" className="h-8 shrink-0 gap-1 px-2.5" onClick={() => onLogVisit(n.id)}>
                                            <Plus className="size-3.5" /> Log visit
                                        </Button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                    <NearbyDistricts from={school.district} counts={counts} onPick={onPickDistrict} onAdd={onAdd} />
                </div>
            ),
        },
    ];

    return (
        <>
            <DetailTabs header={header} tabs={tabs} initialTab={initialTab} />
            <EditVisitDialog schoolName={school.name} visit={editingVisit} onClose={() => setEditingVisit(null)} />
        </>
    );
}

function MenuLink({ children, icon: Icon, onClick, href, title }: { children: React.ReactNode; icon: typeof Route; onClick?: () => void; href?: string; title?: string }) {
    const cls = "flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-muted";
    return href ? (
        <a href={href} target="_blank" rel="noreferrer" title={title} className={cls}>
            <Icon className="size-4 text-muted-foreground" /> {children}
        </a>
    ) : (
        <button type="button" onClick={onClick} className={cls}>
            <Icon className="size-4 text-muted-foreground" /> {children}
        </button>
    );
}
