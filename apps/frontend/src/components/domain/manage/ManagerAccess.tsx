// Super admin chooses what managers can see and do.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { getManagerPermissions, setManagerPermissions } from "@/api/users";
import { getErrorMessage } from "@/lib/errors";
import { MANAGER_OPTIONS, PERMISSION_NEEDS } from "@robago/shared";

const KEY = ["manager-permissions"] as const;

export default function ManagerAccess() {
    const queryClient = useQueryClient();
    const { data: saved } = useQuery({ queryKey: KEY, queryFn: getManagerPermissions });
    const [draft, setDraft] = useState<string[] | null>(null);
    const save = useMutation({
        mutationFn: setManagerPermissions,
        onSuccess: (permissions) => {
            queryClient.setQueryData(KEY, permissions);
            setDraft(null);
            toast.success("Manager access saved.");
        },
        onError: (err) => toast.error(getErrorMessage(err, "Couldn't save manager access.")),
    });
    if (!saved) return null;
    const chosen = draft ?? saved;

    /** Turning one on also turns on what it needs; turning one off also turns off what needs it. */
    function toggle(permission: string, on: boolean) {
        const next = new Set(chosen);
        const queue = [permission];
        while (queue.length) {
            const p = queue.pop()!;
            if (on) next.add(p);
            else next.delete(p);
            for (const [has, needs] of PERMISSION_NEEDS) {
                if (on && has === p) queue.push(needs);
                if (!on && needs === p && next.has(has)) queue.push(has);
            }
        }
        setDraft([...next]);
    }

    return (
        <Card>
            <CardHeader>
                <CardTitle>What managers can do</CardTitle>
                <CardDescription>Applies to every manager. Only super admins can manage logins.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
                <div className="grid gap-6 lg:grid-cols-3">
                    {MANAGER_OPTIONS.map(({ group, items }) => (
                        <fieldset key={group}>
                            <legend className="mb-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                                {group}
                            </legend>
                            {items.map(({ permission, label }) => (
                                <label key={permission} className="flex cursor-pointer items-center justify-between gap-3 py-2 text-sm">
                                    {label}
                                    <Switch checked={chosen.includes(permission)} onCheckedChange={(on) => toggle(permission, on)} />
                                </label>
                            ))}
                        </fieldset>
                    ))}
                </div>
                <div className="flex justify-end gap-2">
                    <Button variant="outline" disabled={!draft || save.isPending} onClick={() => setDraft(null)}>
                        Undo changes
                    </Button>
                    <Button disabled={!draft || save.isPending} onClick={() => draft && save.mutate(draft)}>
                        {save.isPending ? "Saving…" : "Save access"}
                    </Button>
                </div>
            </CardContent>
        </Card>
    );
}
