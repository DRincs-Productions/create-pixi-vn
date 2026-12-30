import { RegisteredShops, ShopBaseModel } from "@drincs/pixi-vn-inventory";
import "./items";

export const market = new ShopBaseModel("market", {
    name: "Market",
    initialMoney: 100,
    initialItems: { "apple": 5 },
    products: { "apple": 10 },
});

RegisteredShops.add(market);
