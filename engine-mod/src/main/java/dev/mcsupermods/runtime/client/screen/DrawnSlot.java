package dev.mcsupermods.runtime.client.screen;

/**
 * Where an open screen puts a menu slot's item area, as the screen itself places it (ADR 0142 D2, B1000 CS3): 26.3 from
 * the slot ({@code slot.x + leftPos}, {@code slot.y + topPos}), 26.4 from its slot widget. Read by
 * {@code VersionedContainerScreen.drawnSlots()} for the client GameTest, which checks both against {@link ScreenGeometry}.
 *
 * @param menuIndex the slot's index in the menu
 * @param x the item area's left in GUI pixels on the screen
 * @param y the item area's top
 * @param section 26.4: the name of the slot's {@code Slot.Section}, whose widget group sets the keyboard tab order;
 *     26.3: empty (no sections)
 * @param group 26.4: the position of the widget group the slot is in among the screen's children (slots of one section
 *     share one); 26.3: -1
 */
public record DrawnSlot(int menuIndex, int x, int y, String section, int group) {}
