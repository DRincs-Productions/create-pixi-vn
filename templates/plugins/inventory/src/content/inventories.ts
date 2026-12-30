import { inventory } from "@drincs/pixi-vn-inventory";
import "./characters";
import "./items";

// What each character starts a new game with.
inventory.define("mc", {
    money: 20,
    items: { "apple": 1, "sword": 1 },
});
