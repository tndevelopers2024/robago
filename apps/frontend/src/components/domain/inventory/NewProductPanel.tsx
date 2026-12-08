// A brand-new product takes its category (and so raw / finished) from the Category field; only the unit is asked here.
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCreateProductMutation } from "@/hooks/queries/useProductsQueries";
import { Unit } from "@robago/shared";
import type { CategoryDTO, ProductDTO } from "@/types";
import { typeLabel } from "./CategoryField";

interface NewProductPanelProps {
    name: string;
    category: CategoryDTO | undefined;
    onCreated: (product: ProductDTO) => void;
    onCancel: () => void;
}

export function NewProductPanel({ name, category, onCreated, onCancel }: NewProductPanelProps) {
    const [unit, setUnit] = useState<Unit>(Unit.Piece);
    const createProduct = useCreateProductMutation();

    async function save() {
        if (!category) return;
        try {
            onCreated(await createProduct.mutateAsync({ name, type: category.type, unit, categoryId: category._id }));
        } catch {
            // the mutation shows the error
        }
    }

    return (
        <div className="space-y-3 rounded-lg border bg-muted/40 p-3">
            <div>
                <p className="text-sm font-semibold">New product: {name}</p>
                <p className="text-xs text-muted-foreground">
                    {category ? `${category.title} · ${typeLabel(category.type)}` : "Choose or add its category above."}
                </p>
            </div>
            <div className="flex items-center gap-2">
                <Select value={unit} onValueChange={(v) => setUnit(v as Unit)}>
                    <SelectTrigger className="mr-auto w-36 bg-white" aria-label="Unit">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {Object.values(Unit).map((u) => (
                            <SelectItem key={u} value={u}>
                                {u}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <Button type="button" variant="outline" size="sm" onClick={onCancel}>
                    Cancel
                </Button>
                <Button type="button" size="sm" onClick={save} disabled={!category || createProduct.isPending}>
                    {createProduct.isPending ? "Adding…" : "Add product"}
                </Button>
            </div>
        </div>
    );
}
