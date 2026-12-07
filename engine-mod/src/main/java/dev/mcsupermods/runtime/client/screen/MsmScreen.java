package dev.mcsupermods.runtime.client.screen;

import dev.mcsupermods.runtime.loader.ScreenDefinition;
import dev.mcsupermods.runtime.registry.screen.MsmScreenMenu;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import net.minecraft.locale.Language;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.Identifier;
import net.minecraft.world.entity.player.Inventory;
import net.minecraft.world.inventory.Slot;

/**
 * A container's or machine's screen of its own (ADR 0142 D2, B1004), the screen of the menu type
 * {@code msm_runtime:screen}: the background picture, the bars cut by the machine's values, the title, the inventory
 * label and the labels, each where {@link ScreenGeometry} puts it; the slots and their items are vanilla's, at the places
 * the menu gave them (B1003). Draws only through {@link ScreenDraw}, so it names no class of one version; the per-version
 * base screen {@link VersionedContainerScreen} turns vanilla's background and label methods into {@link #drawBackground}
 * and {@link #drawLabels}.
 *
 * <p>The pictures' sizes are read once when the screen is made ({@link ScreenPictures}). A label's text is a language key
 * when the game has a translation for it, else plain text. When this client did not load the screen the server opened
 * (the jars differ; {@code MsmScreenMenu.screen()} is empty), a plain grey panel is drawn with a frame at each slot and a
 * line saying so in place of the inventory label.
 *
 * <p>{@link #drawn()} keeps what the last frame drew, in GUI pixels on the screen, for the client GameTest.
 */
public class MsmScreen extends VersionedContainerScreen<MsmScreenMenu> {
    /** The panel colour of a screen this client did not load. */
    static final int MISSING_PANEL = 0xFFC6C6C6;
    /** The slot frame colour of a screen this client did not load. */
    static final int MISSING_SLOT = 0xFF8B8B8B;
    /** The colour of the line saying the screen was not loaded. */
    static final int MISSING_TEXT = 0xAA0000;

    private final Optional<ScreenDefinition> screen;
    private final Map<Identifier, Optional<int[]>> sizes = new HashMap<>();
    private volatile Drawn drawn = Drawn.NOTHING;
    private Drawn building = Drawn.NOTHING;

    /** A line of text drawn, in GUI pixels on the screen. */
    public record Text(String text, int x, int y, int rgb) {}

    /**
     * What the last frame drew, in GUI pixels on the screen.
     *
     * @param background where the background picture went (empty size before the first frame)
     * @param bars each bar's drawn part, in the definition's order ({@link ScreenGeometry.Cut#NONE}'s size 0 when empty)
     * @param texts the title, the inventory label (when shown) and the labels, in that order
     */
    public record Drawn(ScreenGeometry.Rect background, List<ScreenGeometry.Rect> bars, List<Text> texts) {
        static final Drawn NOTHING = new Drawn(new ScreenGeometry.Rect(0, 0, 0, 0), List.of(), List.of());

        public Drawn {
            bars = List.copyOf(bars);
            texts = List.copyOf(texts);
        }
    }

    public MsmScreen(MsmScreenMenu menu, Inventory inventory, Component title) {
        super(menu, inventory, title, menu.screen().map(s -> s.size().width()).orElse(ScreenDefinition.Size.DEFAULT.width()),
                menu.screen().map(s -> s.size().height()).orElse(ScreenDefinition.Size.DEFAULT.height()));
        this.screen = menu.screen();
        screen.ifPresent(s -> {
            sizes.put(s.background(), ScreenPictures.size(s.background()));
            for (ScreenDefinition.Bar bar : s.bars()) {
                sizes.computeIfAbsent(bar.picture(), ScreenPictures::size);
            }
        });
    }

    /** The layout of this screen's definition with its background at {@code leftPos}, {@code topPos}; empty when not loaded. */
    public Optional<ScreenGeometry.Layout> layout() {
        return screen.map(s -> ScreenGeometry.layout(s, this::pictureSize, new ScreenGeometry.Point(leftPos, topPos)));
    }

    /** What the last frame drew. */
    public Drawn drawn() {
        return drawn;
    }

    /** The text a label's {@code text} shows: the translation when the game has one for it as a key, else the text itself. */
    public static Component labelText(String text) {
        return Language.getInstance().has(text) ? Component.translatable(text) : Component.literal(text);
    }

    private Optional<int[]> pictureSize(Identifier picture) {
        return sizes.getOrDefault(picture, Optional.empty());
    }

    @Override
    protected void drawBackground(ScreenDraw draw) {
        List<ScreenGeometry.Rect> bars = new ArrayList<>();
        ScreenGeometry.Rect background = new ScreenGeometry.Rect(leftPos, topPos, imageWidth, imageHeight);
        if (screen.isEmpty()) {
            draw.fill(leftPos, topPos, leftPos + imageWidth, topPos + imageHeight, MISSING_PANEL);
            for (Slot slot : menu.slots) {
                int x = leftPos + slot.x - 1;
                int y = topPos + slot.y - 1;
                draw.fill(x, y, x + ScreenGeometry.ITEM_SIZE + 2, y + ScreenGeometry.ITEM_SIZE + 2, MISSING_SLOT);
            }
        } else {
            ScreenDefinition definition = screen.get();
            ScreenGeometry.Layout layout = layout().orElseThrow();
            background = layout.background();
            int[] size = pictureSize(definition.background()).orElse(new int[] {background.width(), background.height()});
            draw.blit(ScreenPictures.texture(definition.background()), background.x(), background.y(), 0, 0, background.width(),
                    background.height(), size[0], size[1]);
            for (ScreenGeometry.BarPlace bar : layout.bars()) {
                ScreenGeometry.Rect at = bar.rect();
                int[] values = ScreenGeometry.values(bar.source(), menu::value);
                ScreenGeometry.Cut cut = ScreenGeometry.cut(bar.direction(), at.width(), at.height(), values[0], values[1]);
                if (cut.drawn()) {
                    draw.blit(ScreenPictures.texture(bar.picture()), at.x() + cut.x(), at.y() + cut.y(), cut.u(), cut.v(), cut.width(),
                            cut.height(), at.width(), at.height());
                }
                bars.add(new ScreenGeometry.Rect(at.x() + cut.x(), at.y() + cut.y(), cut.width(), cut.height()));
            }
        }
        building = new Drawn(background, bars, List.of());
    }

    /** Draws in pixels from the background's corner (vanilla moves the drawing there before the labels). */
    @Override
    protected void drawLabels(ScreenDraw draw) {
        List<Text> texts = new ArrayList<>();
        if (screen.isEmpty()) {
            text(draw, texts, title, 8, 6, ScreenDefinition.LABEL_GREY);
            text(draw, texts, Component.translatableWithFallback("screen.msm_runtime.not_loaded",
                    "This game did not load the screen %s", menu.screenId().toString()), 8, 72, MISSING_TEXT);
        } else {
            ScreenDefinition definition = screen.get();
            ScreenGeometry.Layout layout = ScreenGeometry.layout(definition, this::pictureSize, new ScreenGeometry.Point(0, 0));
            text(draw, texts, title, layout.title().x(), layout.title().y(), definition.title().colour());
            layout.inventoryLabel().ifPresent(p -> text(draw, texts, playerInventoryTitle, p.x(), p.y(), ScreenDefinition.LABEL_GREY));
            for (int i = 0; i < definition.labels().size(); i++) {
                ScreenDefinition.Label label = definition.labels().get(i);
                ScreenGeometry.Point at = layout.labels().get(i);
                text(draw, texts, labelText(label.text()), at.x(), at.y(), label.colour());
            }
        }
        drawn = new Drawn(building.background(), building.bars(), texts);
    }

    private void text(ScreenDraw draw, List<Text> texts, Component text, int x, int y, int rgb) {
        draw.text(text, x, y, rgb);
        texts.add(new Text(text.getString(), x + leftPos, y + topPos, rgb));
    }
}
