import { Button } from "@/components/ui/button";
import { Dialog, FullscreenDialogContent } from "@/components/ui/fullscreen-dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { INTERFACE_DATA_USE_QUERY_KEY } from "@/constants";
import { useSearchParamState, useSetSearchParamState } from "@/lib/hooks/navigation-hooks";
import { equipment, inventory } from "@drincs/pixi-vn-inventory";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Backpack, Check, Package } from "lucide-react";
import { type ComponentType, type ReactNode, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

/** The items with this category can be equipped from this menu. Any owned item can be equipped by code. */
const EQUIPPABLE_CATEGORY = "equippable";
/** The character whose inventory is shown. */
const PLAYER_ID = "mc";

const inventoryKey = [INTERFACE_DATA_USE_QUERY_KEY, "inventory", PLAYER_ID];

function useInventory() {
    return useQuery({
        queryKey: inventoryKey,
        queryFn: () => ({
            money: inventory.getMoney(PLAYER_ID),
            items: inventory.getItems(PLAYER_ID),
            equipped: equipment.get(PLAYER_ID),
        }),
    });
}

export function InventoryBalance({ overlay = true }: { overlay?: boolean }) {
    const { data } = useInventory();
    const { t, i18n } = useTranslation("ui");
    const balance = new Intl.NumberFormat(i18n.resolvedLanguage, {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 0,
    }).format(data?.money ?? 0);

    return (
        <span
            className={overlay
                ? "self-center px-1 text-sm font-medium text-white tabular-nums [text-shadow:0_0_3px_black,0_0_6px_black] sm:text-base"
                : "px-2 text-sm font-medium tabular-nums"}
        >
            <span className="sr-only">{t("inventoryMoney", { defaultValue: "Money" })} </span>
            {balance}
        </span>
    );
}

export function InventoryTrigger({
    button: TriggerButton,
}: {
    button: ComponentType<{
        ariaLabel: string;
        "aria-label": string;
        onClick: () => void;
        children: ReactNode;
    }>;
}) {
    const { t } = useTranslation("ui");
    const setOpen = useSetSearchParamState<boolean>("inventory");
    const label = t("inventoryTitle", { defaultValue: "Inventory" });

    return (
        <TriggerButton ariaLabel={label} aria-label={label} onClick={() => setOpen(true)}>
            <Backpack className="size-6 sm:size-8 md:size-10" />
        </TriggerButton>
    );
}

export function InventoryMenu() {
    const { t, i18n } = useTranslation("ui");
    const open = useSearchParamState<boolean>("inventory");
    const setOpen = useSetSearchParamState<boolean>("inventory");
    const queryClient = useQueryClient();
    const { data } = useInventory();
    const [selectedId, setSelectedId] = useState<string>();
    const [selectedCategory, setSelectedCategory] = useState<string>();
    const allItems = data?.items ?? [];
    const equipped: string[] = data?.equipped ?? [];
    const categories = [...new Set(allItems.flatMap(({ item }) => item.categories ?? []))];
    // The selected category can disappear with its last item.
    const category = categories.find((value) => value === selectedCategory);
    const items = category
        ? allItems.filter(({ item }) => item.categories?.includes(category))
        : allItems;
    const categoryLabel = (value: string) =>
        t(`inventoryCategories.${value}`, { defaultValue: value.charAt(0).toUpperCase() + value.slice(1) });
    const selected = items.find(({ id }) => id === selectedId) ?? items[0];
    const isSelectedEquipped = selected ? equipped.includes(selected.id) : false;
    const description = selected && "description" in selected.item &&
        typeof selected.item.description === "string" ? selected.item.description : undefined;

    useEffect(
        () => inventory.addOnChange(() => {
            void queryClient.invalidateQueries({ queryKey: inventoryKey });
        }),
        [queryClient],
    );

    return (
        <Dialog open={open ?? false} onOpenChange={(isOpen) => setOpen(isOpen || undefined)}>
            <FullscreenDialogContent
                title={t("inventoryTitle", { defaultValue: "Inventory" })}
                toolbar={<InventoryBalance overlay={false} />}
            >
                {categories.length > 0 && (
                    <div
                        role="group"
                        aria-label={t("inventoryCategoryFilter", { defaultValue: "Filter by category" })}
                        className="flex shrink-0 flex-wrap gap-2 px-4 pt-4 sm:px-6"
                    >
                        {[undefined, ...categories].map((value) => (
                            <Button
                                key={value ?? ""}
                                size="sm"
                                variant={value === category ? "default" : "outline"}
                                aria-pressed={value === category}
                                onClick={() => setSelectedCategory(value)}
                            >
                                {value === undefined
                                    ? t("inventoryAllCategories", { defaultValue: "All" })
                                    : categoryLabel(value)}
                            </Button>
                        ))}
                    </div>
                )}
                <ScrollArea className="min-h-0 flex-1">
                    {selected ? (
                        <div className="grid gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(12rem,28%)] sm:gap-6 sm:p-6">
                            <ul className="grid grid-cols-4 content-start gap-2 lg:grid-cols-6 xl:grid-cols-8">
                                {items.map(({ id, item, quantity }) => (
                                    <li key={id}>
                                        <button
                                            type="button"
                                            aria-label={`${item.name || id}, ×${quantity}${equipped.includes(id) ? `, ${t("inventoryEquipped", { defaultValue: "Equipped" })}` : ""}`}
                                            aria-pressed={id === selected.id}
                                            title={item.name || id}
                                            onClick={() => setSelectedId(id)}
                                            className="relative grid aspect-square w-full place-items-center rounded-lg border bg-card text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-accent-foreground"
                                        >
                                            <Package aria-hidden="true" className="size-1/2 max-h-10 max-w-10" />
                                            {equipped.includes(id) && (
                                                <span aria-hidden="true" className="absolute top-1 left-1 rounded-full bg-primary p-0.5 text-primary-foreground">
                                                    <Check className="size-3" />
                                                </span>
                                            )}
                                            <span aria-hidden="true" className="absolute right-1 bottom-1 rounded bg-background px-1 text-[10px] font-medium text-foreground tabular-nums sm:text-xs">
                                                ×{quantity}
                                            </span>
                                        </button>
                                    </li>
                                ))}
                                {Array.from({ length: Math.max(0, 24 - items.length) }, (_, index) => (
                                    <li key={`empty-${index}`} aria-hidden="true" className="aspect-square rounded-lg border border-border/50 bg-muted/20" />
                                ))}
                            </ul>
                            <section aria-labelledby="inventory-item-name" className="self-start overflow-hidden rounded-xl border bg-card text-card-foreground">
                                <div className="relative grid aspect-[2/1] place-items-center border-b bg-muted/50 sm:aspect-square">
                                    <Package aria-hidden="true" className="size-2/5 max-h-28 max-w-28 text-muted-foreground" />
                                    <span className="absolute right-3 bottom-3 rounded-md bg-background px-2 py-1 text-sm font-medium tabular-nums">
                                        ×{selected.quantity}
                                    </span>
                                </div>
                                <div className="grid gap-2 p-4">
                                    <h2 id="inventory-item-name" className="break-words text-lg font-semibold">
                                        {selected.item.name || selected.id}
                                    </h2>
                                    {(selected.item.categories?.length ?? 0) > 0 && (
                                        <ul
                                            aria-label={t("inventoryItemCategories", { defaultValue: "Categories" })}
                                            className="flex flex-wrap gap-1"
                                        >
                                            {selected.item.categories?.map((value) => (
                                                <li key={value} className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                                                    {categoryLabel(value)}
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                    <p className="break-words text-sm text-muted-foreground">
                                        {description || t("inventoryNoDescription", { defaultValue: "No description available." })}
                                    </p>
                                    <dl className="mt-2 flex justify-between gap-2 border-t pt-3 text-sm">
                                        <dt className="text-muted-foreground">{t("inventoryReferenceValue", { defaultValue: "Reference value" })}</dt>
                                        <dd className="tabular-nums">{new Intl.NumberFormat(i18n.resolvedLanguage).format(selected.item.value)}</dd>
                                    </dl>
                                    {selected.item.categories?.includes(EQUIPPABLE_CATEGORY) && (
                                        <Button
                                            className="mt-2 w-full"
                                            variant={isSelectedEquipped ? "outline" : "default"}
                                            onClick={() => {
                                                if (isSelectedEquipped) equipment.unequip(PLAYER_ID, selected.id);
                                                else equipment.equip(PLAYER_ID, selected.id);
                                            }}
                                        >
                                            {isSelectedEquipped
                                                ? t("inventoryUnequip", { defaultValue: "Unequip" })
                                                : t("inventoryEquip", { defaultValue: "Equip" })}
                                        </Button>
                                    )}
                                </div>
                            </section>
                        </div>
                    ) : (
                        <p className="p-4 text-sm text-muted-foreground">
                            {t("inventoryEmpty", { defaultValue: "Your inventory is empty." })}
                        </p>
                    )}
                </ScrollArea>
            </FullscreenDialogContent>
        </Dialog>
    );
}
