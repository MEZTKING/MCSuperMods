package dev.mcsupermods.parity;

/**
 * A click on a menu slot as the parity tests make it, named the same on every version; {@code ParityCalls.click} hands it
 * to the game as that version's click type (26.x's {@code ContainerInput}, 1.21.11's {@code ClickType}; ADR 0158 D8,
 * B1383).
 */
enum ParityClick {
    PICKUP,
    QUICK_MOVE,
    SWAP,
    THROW
}
