// A drop-down you can type into: matching options are suggested, and a name that isn't there can be added.
import { useId, useState } from "react";
import { Check, ChevronDown, Plus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface SearchOption {
    value: string;
    label: string;
    hint?: string;
    color?: string;
}

interface SearchSelectProps {
    value: string;
    options: SearchOption[];
    onChange: (value: string) => void;
    /** Called with the typed name when the user picks "Add …". Leave out to disallow adding. */
    onAdd?: (name: string) => void;
    placeholder?: string;
    disabled?: boolean;
    "aria-label": string;
}

const tidy = (s: string) => s.trim().replace(/\s+/g, " ");

export function SearchSelect({ value, options, onChange, onAdd, placeholder, disabled, ...rest }: SearchSelectProps) {
    const listId = useId();
    const [open, setOpen] = useState(false);
    const [text, setText] = useState("");
    const [active, setActive] = useState(0);

    const selected = options.find((o) => o.value === value);
    const query = tidy(text);
    const needle = query.toLowerCase();
    const matches = options.filter((o) => o.label.toLowerCase().includes(needle));
    const canAdd = Boolean(onAdd && query && !options.some((o) => tidy(o.label).toLowerCase() === needle));
    const rows = matches.length + (canAdd ? 1 : 0);

    function close() {
        setOpen(false);
        setText("");
        setActive(0);
    }

    function pick(index: number) {
        if (index < matches.length) onChange(matches[index]!.value);
        else if (canAdd) onAdd?.(query);
        else return;
        close();
    }

    function onKeyDown(e: React.KeyboardEvent) {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (!open) return setOpen(true);
            const step = e.key === "ArrowDown" ? 1 : -1;
            setActive((i) => (rows ? (i + step + rows) % rows : 0));
        } else if (e.key === "Enter" && open) {
            e.preventDefault(); // choose the option; don't submit the form
            pick(active);
        } else if (e.key === "Escape") {
            close();
        }
    }

    const rowClass = (index: number) =>
        cn("flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm", index === active && "bg-accent");

    return (
        <div className="relative">
            <Input
                role="combobox"
                aria-expanded={open}
                aria-controls={listId}
                aria-label={rest["aria-label"]}
                autoComplete="off"
                disabled={disabled}
                className="bg-white pr-9"
                placeholder={selected?.label ?? placeholder}
                value={open ? text : (selected?.label ?? "")}
                onClick={() => setOpen(true)}
                onBlur={close}
                onChange={(e) => {
                    setOpen(true);
                    setText(e.target.value);
                    setActive(0);
                }}
                onKeyDown={onKeyDown}
            />
            <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 opacity-50" />
            {open && (
                <ul
                    id={listId}
                    role="listbox"
                    // keep focus in the box while clicking or scrolling the list
                    onMouseDown={(e) => e.preventDefault()}
                    className="absolute z-50 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border bg-popover p-1 shadow-lg"
                >
                    {matches.map((o, i) => (
                        <li key={o.value} role="option" aria-selected={o.value === value}>
                            <button type="button" tabIndex={-1} className={rowClass(i)} onClick={() => pick(i)}>
                                {o.color && <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: o.color }} />}
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate font-medium">{o.label}</span>
                                    {o.hint && <span className="block text-[11px] text-muted-foreground">{o.hint}</span>}
                                </span>
                                {o.value === value && <Check className="size-4 text-primary" />}
                            </button>
                        </li>
                    ))}
                    {canAdd && (
                        <li role="option" aria-selected={false}>
                            <button
                                type="button"
                                tabIndex={-1}
                                className={cn(rowClass(matches.length), "font-semibold text-primary")}
                                onClick={() => pick(matches.length)}
                            >
                                <Plus className="size-4" /> Add “{query}”
                            </button>
                        </li>
                    )}
                    {rows === 0 && (
                        <li className="px-2.5 py-2 text-sm text-muted-foreground">
                            {onAdd ? "Type a name to add it." : "No matches."}
                        </li>
                    )}
                </ul>
            )}
        </div>
    );
}
