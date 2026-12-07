package dev.mcsupermods.runtime.client.screen;

import dev.mcsupermods.runtime.client.hud.HudLayout;
import dev.mcsupermods.runtime.loader.ScreenDefinition;
import dev.mcsupermods.runtime.registry.container.SlotRole;
import dev.mcsupermods.runtime.registry.screen.ScreenLayout;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.function.Function;
import java.util.function.IntUnaryOperator;
import net.minecraft.resources.Identifier;

/**
 * Where every part of a project screen is drawn (ADR 0142 D2, B1004): the background, the title, the inventory label,
 * the labels, the item area of each slot and each bar with the part of its picture a value shows. Pure: it reads a
 * {@link ScreenDefinition}, the pictures' sizes and the menu's data values, touches no client class, so JUnit runs it,
 * {@code MsmScreen} draws from it and the golden {@code fixtures/screen-layout/golden.json} pins it for the Screen
 * Studio (B1010), which must place the same parts in the same places.
 *
 * <p>The rules, written from ADR 0142 D2 (never from vanilla's screen classes):
 * <ul>
 *   <li>The GUI's size is the window's over the GUI scale, rounded up ({@link HudLayout#guiSize}). The background is
 *       centred: its corner at {@code (guiWidth - width) / 2}, {@code (guiHeight - height) / 2}, each divided as Java
 *       divides integers (towards zero).
 *   <li>Every place in the definition is from the background's top-left corner; on the screen it moves by that corner.
 *   <li>The background is the part {@code width} by {@code height} of its picture from the picture's top-left corner.
 *   <li>The title is at the definition's {@code title} (default 8, 6). The player's inventory label ("Inventory") is
 *       {@link #INVENTORY_LABEL_ABOVE} pixels above the first inventory slot's item area, at its left edge, and is not
 *       drawn when the inventory is hidden. Labels are where written.
 *   <li>Slots are the menu's ({@link ScreenLayout#slots}): the screen's slots as written, then the player's 27 and 9.
 *       This class gives each one's 16 by 16 item area; the slot frames are part of the background picture.
 *   <li>A bar's place is its {@code x}, {@code y} and its picture's full size. A value of {@code value} of {@code max}
 *       fills {@link #filled} pixels along the bar's direction, rounded up so that any work shows a pixel; nothing when
 *       {@code max} or {@code value} is 0 or less; never more than the picture. {@code right} shows the left part,
 *       {@code left} the right part, {@code up} the bottom part, {@code down} the top part, each drawn where it sits in
 *       the full picture ({@link #cut}). {@code progress} is data value 2 of 3 (cook progress of total time), {@code fuel}
 *       data value 0 of 1 (burn time left of the fuel's burn time), the furnace's four values ({@link #values}).
 * </ul>
 */
public final class ScreenGeometry {
    /** The size of a slot's item area. */
    public static final int ITEM_SIZE = 16;
    /** Pixels from the inventory label's top to the first inventory slot's item area (vanilla's furnace: 72 and 84). */
    public static final int INVENTORY_LABEL_ABOVE = 12;

    private ScreenGeometry() {}

    /** A rectangle in GUI pixels. */
    public record Rect(int x, int y, int width, int height) {
        /** This rectangle moved by {@code dx}, {@code dy}. */
        public Rect moved(int dx, int dy) {
            return new Rect(x + dx, y + dy, width, height);
        }
    }

    /** A point in GUI pixels. */
    public record Point(int x, int y) {
        /** This point moved by {@code dx}, {@code dy}. */
        public Point moved(int dx, int dy) {
            return new Point(x + dx, y + dy);
        }
    }

    /** A slot's item area: its role, the block's or player's slot index, and the item area's top-left. */
    public record SlotPlace(SlotRole role, int index, int x, int y) {}

    /** A bar: what it shows, which way it fills, and where its full picture sits (empty size when the picture is unknown). */
    public record BarPlace(ScreenDefinition.BarSource source, ScreenDefinition.BarDirection direction, Identifier picture, Rect rect) {}

    /**
     * Every drawn part of a screen, from the corner {@code origin}.
     *
     * @param origin the background's top-left (0, 0 for places from the background's corner; {@code leftPos},
     *     {@code topPos} on a screen)
     * @param inventoryLabel empty when the inventory is hidden
     */
    public record Layout(Point origin, Rect background, Point title, Optional<Point> inventoryLabel, List<Point> labels, List<SlotPlace> slots,
            List<BarPlace> bars) {
        public Layout {
            labels = List.copyOf(labels);
            slots = List.copyOf(slots);
            bars = List.copyOf(bars);
        }
    }

    /**
     * The part of a bar's picture drawn for a value: {@code x}, {@code y} from the bar's top-left, {@code u}, {@code v} in
     * the picture, and the size; a size of 0 draws nothing.
     */
    public record Cut(int x, int y, int u, int v, int width, int height) {
        public static final Cut NONE = new Cut(0, 0, 0, 0, 0, 0);

        /** Whether anything is drawn. */
        public boolean drawn() {
            return width > 0 && height > 0;
        }
    }

    /** The background's corner in a GUI of {@code guiWidth} by {@code guiHeight}: centred, as integers divide. */
    public static Point origin(int guiWidth, int guiHeight, ScreenDefinition.Size size) {
        return new Point((guiWidth - size.width()) / 2, (guiHeight - size.height()) / 2);
    }

    /** The first inventory slot's item area, or empty when the inventory is hidden. */
    public static Optional<Point> inventory(ScreenDefinition screen) {
        if (!screen.playerInventory().shown()) {
            return Optional.empty();
        }
        ScreenDefinition.Place at = screen.playerInventory().at(screen.size());
        return Optional.of(new Point(at.x(), at.y()));
    }

    /**
     * Every drawn part of {@code screen} with its background's corner at {@code origin}; {@code pictureSize} gives a
     * picture's width and height by its id ({@code ns:path} for {@code assets/ns/textures/path.png}), empty when unknown
     * (the bar is then not drawn).
     */
    public static Layout layout(ScreenDefinition screen, Function<Identifier, Optional<int[]>> pictureSize, Point origin) {
        int dx = origin.x();
        int dy = origin.y();
        Rect background = new Rect(dx, dy, screen.size().width(), screen.size().height());
        Point title = new Point(screen.title().x(), screen.title().y()).moved(dx, dy);
        Optional<Point> inventoryLabel = inventory(screen).map(p -> new Point(p.x(), p.y() - INVENTORY_LABEL_ABOVE).moved(dx, dy));
        List<Point> labels = new ArrayList<>();
        for (ScreenDefinition.Label label : screen.labels()) {
            labels.add(new Point(label.x(), label.y()).moved(dx, dy));
        }
        List<SlotPlace> slots = new ArrayList<>();
        for (ScreenLayout.MenuSlot slot : ScreenLayout.slots(screen)) {
            slots.add(new SlotPlace(slot.role(), slot.index(), slot.x() + dx, slot.y() + dy));
        }
        List<BarPlace> bars = new ArrayList<>();
        for (ScreenDefinition.Bar bar : screen.bars()) {
            int[] size = pictureSize.apply(bar.picture()).orElse(new int[] {0, 0});
            bars.add(new BarPlace(bar.source(), bar.direction(), bar.picture(), new Rect(bar.x() + dx, bar.y() + dy, size[0], size[1])));
        }
        return new Layout(origin, background, title, inventoryLabel, labels, slots, bars);
    }

    /** Pixels a bar of {@code size} fills for {@code value} of {@code max}: rounded up, 0 to {@code size}. */
    public static int filled(int size, int value, int max) {
        if (size <= 0 || max <= 0 || value <= 0) {
            return 0;
        }
        long n = ((long) size * value + max - 1) / max;
        return (int) Math.min(size, n);
    }

    /** The part of a {@code width} by {@code height} bar picture drawn for {@code value} of {@code max}. */
    public static Cut cut(ScreenDefinition.BarDirection direction, int width, int height, int value, int max) {
        Cut cut = switch (direction) {
            case RIGHT -> {
                int f = filled(width, value, max);
                yield new Cut(0, 0, 0, 0, f, height);
            }
            case LEFT -> {
                int f = filled(width, value, max);
                yield new Cut(width - f, 0, width - f, 0, f, height);
            }
            case UP -> {
                int f = filled(height, value, max);
                yield new Cut(0, height - f, 0, height - f, width, f);
            }
            case DOWN -> {
                int f = filled(height, value, max);
                yield new Cut(0, 0, 0, 0, width, f);
            }
        };
        return cut.drawn() ? cut : Cut.NONE;
    }

    /**
     * The value and the maximum a bar of {@code source} shows from the menu's four data values ({@code data} by index:
     * lit time, lit duration, cook progress, cook total time).
     */
    public static int[] values(ScreenDefinition.BarSource source, IntUnaryOperator data) {
        return switch (source) {
            case PROGRESS -> new int[] {data.applyAsInt(2), data.applyAsInt(3)};
            case FUEL -> new int[] {data.applyAsInt(0), data.applyAsInt(1)};
        };
    }
}
