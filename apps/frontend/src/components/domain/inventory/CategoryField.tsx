// Category: search and pick, or add a new one (which only needs to know if it holds raw materials or finished goods).
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { SearchSelect } from "@/components/shared/SearchSelect";
import { useCreateCategoryMutation } from "@/hooks/queries/useCategoriesQueries";
import { ProductType, TAG_COLOR_OPTIONS } from "@robago/shared";
import type { CategoryDTO } from "@/types";

interface CategoryFieldProps {
    canAdd: boolean;
    value: string;
    categories: CategoryDTO[];
    onChange: (category: CategoryDTO) => void;
}

export const typeLabel = (type: ProductType) => (type === ProductType.RawMaterial ? "Raw material" : "Finished product");

export function CategoryField({ canAdd, value, categories, onChange }: CategoryFieldProps) {
    const [newTitle, setNewTitle] = useState("");
    const createCategory = useCreateCategoryMutation();

    async function add(type: ProductType) {
        try {
            const tagColor = TAG_COLOR_OPTIONS[categories.length % TAG_COLOR_OPTIONS.length]!.value;
            onChange(await createCategory.mutateAsync({ title: newTitle, type, tagColor, description: "" }));
            setNewTitle("");
        } catch {
            // the mutation shows the error
        }
    }

    return (
        <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Category</label>
            <SearchSelect
                aria-label="Category"
                placeholder="Search or add a category"
                value={value}
                options={categories.map((c) => ({ value: c._id, label: c.title, hint: typeLabel(c.type), color: c.tagColor }))}
                onChange={(id) => {
                    setNewTitle("");
                    const category = categories.find((c) => c._id === id);
                    if (category) onChange(category);
                }}
                onAdd={canAdd ? setNewTitle : undefined}
                disabled={createCategory.isPending}
            />
            {newTitle && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 p-3">
                    <p className="mr-auto text-sm">
                        <strong>{newTitle}</strong> is for:
                    </p>
                    {Object.values(ProductType).map((type) => (
                        <Button key={type} type="button" size="sm" disabled={createCategory.isPending} onClick={() => add(type)}>
                            {typeLabel(type)}
                        </Button>
                    ))}
                    <Button type="button" size="sm" variant="outline" onClick={() => setNewTitle("")}>
                        Cancel
                    </Button>
                </div>
            )}
        </div>
    );
}
