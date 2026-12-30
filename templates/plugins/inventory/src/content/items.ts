import { ItemBaseModel, RegisteredItems } from "@drincs/pixi-vn-inventory";

export const apple = new ItemBaseModel("apple", {
    name: "Apple",
    description: "A crisp snack for the road.",
    value: 3,
    categories: ["food"],
});

export const sword = new ItemBaseModel("sword", {
    name: "Sword",
    description: "Old, but still sharp.",
    value: 30,
    categories: ["weapons", "equippable"],
});

RegisteredItems.add([apple, sword]);
