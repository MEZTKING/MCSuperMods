/**
 * Screens of a container's or machine's own (ADR 0142 D2, as amended after B1000), the server half: {@code MsmScreens}
 * (the extended menu type {@code msm_runtime:screen}, which blocks use a screen and the load-time checks),
 * {@code ScreenOpening} (the opening data: the screen's id and the block's slot count), {@code MsmScreenMenu} (the menu,
 * slots by role through the {@code SlotFactory} seam), {@code ScreenSlot} and {@code ScreenResultSlot} (the roles' rules),
 * and the pure {@code ScreenLayout} (a screen's menu slots and its checks against a block) and {@code QuickMoveOrder}
 * (shift-click order, from B1000's CS5 table). The client draws the screen ({@code client.screen}, B1004).
 */
package dev.mcsupermods.runtime.registry.screen;
