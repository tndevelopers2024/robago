// src/components/domain/inventory/CreateStockDialog.tsx
import { useState } from "react";
import { useForm, FormProvider } from "react-hook-form";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthProvider";
import { SearchSelect } from "@/components/shared/SearchSelect";
import { NewProductPanel } from "./NewProductPanel";
import { CategoryField } from "./CategoryField";
import { useCategoriesQuery } from "@/hooks/queries/useCategoriesQueries";
import InputField from "@/components/InputField";
import { useProductsQuery } from "@/hooks/queries/useProductsQueries";
import { useCreateInventoryMutation } from "@/hooks/queries/useInventoryQueries";
import { warehouseQueries, supplierQueries } from "@/hooks/queries/taggedEntityInstances";
import { Permission, ProductType, TAG_COLOR_OPTIONS, type CreateInventoryInput } from "@robago/shared";
import type { CategoryDTO, ProductDTO } from "@/types";
import { Plus, PackagePlus } from "lucide-react";

interface CreateStockDialogProps {
    trigger?: React.ReactNode;
    defaultWarehouseId?: string;
}

interface FormValues {
    productId: string;
    warehouseId: string;
    supplierId: string;
    quantity: number;
    price: number;
    alertThreshold?: number | "";
    location: string;
}

export function CreateStockDialog({ trigger, defaultWarehouseId }: CreateStockDialogProps) {
    const [open, setOpen] = useState(false);
    const queryClient = useQueryClient();

    const { data: products, isLoading: productsLoading } = useProductsQuery();
    const { data: warehouses, isLoading: warehousesLoading } = warehouseQueries.useList();
    const { data: suppliers, isLoading: suppliersLoading } = supplierQueries.useList();

    const createMutation = useCreateInventoryMutation();
    const createWarehouse = warehouseQueries.useCreate();
    const createSupplier = supplierQueries.useCreate();
    const [newProduct, setNewProduct] = useState("");
    const canAdd = useAuth().can(Permission.CatalogManage);
    // Narrows the product list, and is the category of a new product. (A stock entry itself stores only the product.)
    const [categoryId, setCategoryId] = useState("");
    const { data: categories } = useCategoriesQuery();

    const form = useForm<FormValues>({
        defaultValues: {
            productId: "",
            warehouseId: defaultWarehouseId ?? "",
            supplierId: "none",
            quantity: 0,
            price: 100,
            alertThreshold: 20,
            location: "",
        },
    });

    const selectedProductId = form.watch("productId");
    const selectedProduct = products?.find((p) => p._id === selectedProductId);
    const isRaw = selectedProduct?.type === ProductType.RawMaterial;

    const categoryOf = (p: ProductDTO) => (typeof p.categoryId === "string" ? p.categoryId : p.categoryId?._id) ?? "";

    function pickCategory(category: CategoryDTO) {
        setCategoryId(category._id);
        const current = products?.find((p) => p._id === form.getValues("productId"));
        if (current && categoryOf(current) !== category._id) form.setValue("productId", "");
    }

    function selectProduct(id: string, type: ProductType | undefined) {
        form.setValue("productId", id);
        if (type === ProductType.RawMaterial) {
            if (form.getValues("supplierId") === "none") form.setValue("supplierId", "");
            if (!form.getValues("alertThreshold")) form.setValue("alertThreshold", 50);
        } else {
            form.setValue("supplierId", "none");
        }
    }

    function productCreated(product: ProductDTO) {
        setNewProduct("");
        setCategoryId(categoryOf(product));
        selectProduct(product._id, product.type);
    }

    /** Add a warehouse or supplier by name, then select it. */
    async function addNamed(field: "warehouseId" | "supplierId", name: string) {
        const create = field === "warehouseId" ? createWarehouse : createSupplier;
        const count = (field === "warehouseId" ? warehouses : suppliers)?.length ?? 0;
        const tagColor = TAG_COLOR_OPTIONS[count % TAG_COLOR_OPTIONS.length]!.value;
        try {
            const created = await create.mutateAsync({ name, tagColor, description: "" });
            form.setValue(field, created._id);
        } catch {
            // the mutation shows the error
        }
    }

    async function handleSubmit(values: FormValues) {
        if (!values.productId) {
            toast.error("Please select a product / model.");
            return;
        }
        if (!values.warehouseId) {
            toast.error("Please select a warehouse / godown.");
            return;
        }
        if (!values.location.trim()) {
            toast.error("Please enter a storage location.");
            return;
        }
        if (values.price <= 0) {
            toast.error("Please enter a valid unit cost rate (price).");
            return;
        }
        if (isRaw) {
            if (!values.supplierId || values.supplierId === "none") {
                toast.error("Select a supplier for raw materials.");
                return;
            }
            if (values.alertThreshold === "" || values.alertThreshold == null) {
                toast.error("Alert threshold is required for raw materials.");
                return;
            }
        }

        const payload: CreateInventoryInput = {
            productId: values.productId,
            warehouseId: values.warehouseId,
            location: values.location.trim(),
            price: Number(values.price),
            quantity: Number(values.quantity ?? 0),
            ...(values.alertThreshold !== "" && values.alertThreshold != null
                ? { alertThreshold: Number(values.alertThreshold) }
                : {}),
            ...(values.supplierId && values.supplierId !== "none"
                ? { supplierId: values.supplierId }
                : {}),
        };

        try {
            await createMutation.mutateAsync(payload);
            queryClient.invalidateQueries({ queryKey: ["inventory"] });
            queryClient.invalidateQueries({ queryKey: ["transactions"] });
            setOpen(false);
            setCategoryId("");
            form.reset({
                productId: "",
                warehouseId: defaultWarehouseId ?? "",
                supplierId: "none",
                quantity: 0,
                price: 100,
                alertThreshold: 20,
                location: "",
            });
        } catch {
            // Error toast handled by createMutation.onError
        }
    }

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                {trigger ?? (
                    <Button className="bg-primary hover:bg-primary/90 shadow-xs">
                        <Plus className="size-4 mr-1.5" /> + New Stock SKU
                    </Button>
                )}
            </DialogTrigger>
            <DialogContent
                className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"
                // Escape closes an open drop-down first, not the whole form
                onEscapeKeyDown={(e) => {
                    if (document.querySelector('[role="combobox"][aria-expanded="true"][aria-controls]:focus')) e.preventDefault();
                }}
            >
                <DialogHeader>
                    <div className="flex items-center gap-2">
                        <div className="flex size-9 items-center justify-center rounded-lg bg-accent text-primary">
                            <PackagePlus className="size-5" />
                        </div>
                        <div>
                            <DialogTitle>Create Stock Inventory Entry</DialogTitle>
                            <DialogDescription>
                                Add a catalog product to a warehouse or factory floor location with initial stock.
                            </DialogDescription>
                        </div>
                    </div>
                </DialogHeader>

                <FormProvider {...form}>
                    <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4 pt-1">
                        {/* 1. Product / Model Combobox/Select */}
                        <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-slate-700">
                                Product / Model <span className="text-red-500">*</span>
                            </label>
                            <SearchSelect
                                aria-label="Product / Model"
                                placeholder={productsLoading ? "Loading products…" : "Search or add a product"}
                                value={form.watch("productId")}
                                options={(products ?? []).filter((p) => !categoryId || categoryOf(p) === categoryId).map((p) => ({
                                    value: p._id,
                                    label: p.name,
                                    hint: `${p.type === ProductType.RawMaterial ? "Raw Material" : "Finished Product"} • Unit: ${p.unit}`,
                                }))}
                                onChange={(id) => {
                                    setNewProduct("");
                                    const product = products?.find((p) => p._id === id);
                                    if (product) setCategoryId(categoryOf(product));
                                    selectProduct(id, product?.type);
                                }}
                                onAdd={
                                    canAdd
                                        ? (name) => {
                                              form.setValue("productId", "");
                                              setNewProduct(name);
                                          }
                                        : undefined
                                }
                            />
                            {selectedProduct && (
                                <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                                    <span>
                                        Type:{" "}
                                        <strong className="text-slate-700">
                                            {selectedProduct.type === ProductType.RawMaterial
                                                ? "Raw Material (Fabric/Trim)"
                                                : "Finished Product (Bag)"}
                                        </strong>
                                    </span>
                                    •
                                    <span>
                                        Tracking Unit:{" "}
                                        <strong className="text-slate-700">
                                            {selectedProduct.unit}
                                        </strong>
                                    </span>
                                </div>
                            )}
                        </div>

                        <CategoryField canAdd={canAdd} value={categoryId} categories={categories ?? []} onChange={pickCategory} />
                        {newProduct && (
                            <NewProductPanel
                                key={newProduct}
                                name={newProduct}
                                category={categories?.find((c) => c._id === categoryId)}
                                onCreated={productCreated}
                                onCancel={() => setNewProduct("")}
                            />
                        )}

                        {/* 2. Warehouse / Godown */}
                        <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-slate-700">
                                Warehouse / Godown <span className="text-red-500">*</span>
                            </label>
                            <SearchSelect
                                aria-label="Warehouse / Godown"
                                placeholder={warehousesLoading ? "Loading warehouses…" : "Search or add a warehouse"}
                                value={form.watch("warehouseId")}
                                options={(warehouses ?? []).map((w) => ({ value: w._id, label: w.name, color: w.tagColor }))}
                                onChange={(id) => form.setValue("warehouseId", id)}
                                onAdd={canAdd ? (name) => addNamed("warehouseId", name) : undefined}
                                disabled={createWarehouse.isPending}
                            />
                        </div>

                        {/* 3. Supplier / Vendor */}
                        <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-slate-700">
                                Supplier / Vendor {isRaw && <span className="text-red-500">*</span>}
                            </label>
                            <SearchSelect
                                aria-label="Supplier / Vendor"
                                placeholder={suppliersLoading ? "Loading suppliers…" : "Search or add a supplier"}
                                value={form.watch("supplierId")}
                                options={[
                                    ...(isRaw ? [] : [{ value: "none", label: "None (In-House / Factory)" }]),
                                    ...(suppliers ?? []).map((s) => ({ value: s._id, label: s.name, color: s.tagColor })),
                                ]}
                                onChange={(id) => form.setValue("supplierId", id)}
                                onAdd={canAdd ? (name) => addNamed("supplierId", name) : undefined}
                                disabled={createSupplier.isPending}
                            />
                            {isRaw && (
                                <p className="text-[11px] text-slate-400">
                                    Required for raw materials to trace procurement source.
                                </p>
                            )}
                        </div>

                        {/* 4 & 5. Opening Quantity & Unit Cost Rate */}
                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1">
                                <label className="text-xs font-semibold text-slate-700">
                                    Opening Quantity{" "}
                                    {selectedProduct ? `(${selectedProduct.unit})` : ""}
                                </label>
                                <InputField<FormValues>
                                    name="quantity"
                                    type="number"
                                    step="any"
                                    min={0}
                                    onChange={(e) =>
                                        form.setValue("quantity", Number(e.target.value))
                                    }
                                />
                            </div>

                            <div className="space-y-1">
                                <label className="text-xs font-semibold text-slate-700">
                                    Unit Cost Rate (₹) <span className="text-red-500">*</span>
                                </label>
                                <InputField<FormValues>
                                    name="price"
                                    type="number"
                                    step="0.01"
                                    min={0.01}
                                    onChange={(e) =>
                                        form.setValue("price", Number(e.target.value))
                                    }
                                />
                            </div>
                        </div>

                        {/* 6 & 7. Low Stock Alert Level & Location */}
                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1">
                                <label className="text-xs font-semibold text-slate-700">
                                    Low Stock Alert Level {isRaw && <span className="text-red-500">*</span>}
                                </label>
                                <InputField<FormValues>
                                    name="alertThreshold"
                                    type="number"
                                    min={0}
                                    placeholder="Threshold"
                                    onChange={(e) =>
                                        form.setValue(
                                            "alertThreshold",
                                            e.target.value === "" ? "" : Number(e.target.value),
                                        )
                                    }
                                />
                            </div>

                            <div className="space-y-1">
                                <label className="text-xs font-semibold text-slate-700">
                                    Storage Location <span className="text-red-500">*</span>
                                </label>
                                <InputField<FormValues>
                                    name="location"
                                    type="text"
                                    placeholder="e.g. Godown - Bay 2, Rack A"
                                    required
                                />
                            </div>
                        </div>

                        <DialogFooter className="pt-3">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setOpen(false)}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                disabled={form.formState.isSubmitting || createMutation.isPending}
                                className="bg-primary hover:bg-primary/90"
                            >
                                {createMutation.isPending ? "Creating…" : "Create Stock Entry"}
                            </Button>
                        </DialogFooter>
                    </form>
                </FormProvider>
            </DialogContent>
        </Dialog>
    );
}

export default CreateStockDialog;
