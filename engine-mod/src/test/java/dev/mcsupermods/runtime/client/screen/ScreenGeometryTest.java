package dev.mcsupermods.runtime.client.screen;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonParser;
import dev.mcsupermods.runtime.loader.ScreenDefinition;
import dev.mcsupermods.runtime.registry.container.SlotRole;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Optional;
import java.util.zip.CRC32;
import org.junit.jupiter.api.Test;

/** {@link ScreenGeometry} and {@link ScreenPictures#pngSize} (ADR 0142 D2, B1004). */
class ScreenGeometryTest {
    static {
        // ScreenDefinition first: its nested records' Codecs read its PLACE, so touching ScreenDefinition.Title before
        // ScreenDefinition itself builds ScreenDefinition.CODEC around a Title.CODEC that is still null (a class-init
        // cycle; the runtime's scanner always loads ScreenDefinition first).
        java.util.Objects.requireNonNull(ScreenDefinition.CODEC);
    }

    private static ScreenDefinition parse(String json) {
        return ScreenDefinition.parse(JsonParser.parseString(json)).definition().orElseThrow();
    }

    @Test
    void theBackgroundIsCentredAsIntegersDivide() {
        ScreenDefinition.Size size = ScreenDefinition.Size.DEFAULT;
        assertEquals(new ScreenGeometry.Point(125, 37), ScreenGeometry.origin(427, 240, size));
        assertEquals(new ScreenGeometry.Point(372, 187), ScreenGeometry.origin(920, 540, size));
        assertEquals(new ScreenGeometry.Point(72, 7), ScreenGeometry.origin(320, 180, size));
        // A GUI narrower than the screen: Java's division rounds towards zero.
        assertEquals(new ScreenGeometry.Point(-3, 0), ScreenGeometry.origin(169, 167, size));
    }

    @Test
    void barsFillRoundingUp() {
        assertEquals(0, ScreenGeometry.filled(24, 0, 400));
        assertEquals(1, ScreenGeometry.filled(24, 1, 400));
        assertEquals(6, ScreenGeometry.filled(24, 100, 400));
        assertEquals(7, ScreenGeometry.filled(24, 101, 400));
        assertEquals(24, ScreenGeometry.filled(24, 400, 400));
        assertEquals(24, ScreenGeometry.filled(24, 70000, 400));
        assertEquals(0, ScreenGeometry.filled(24, -5, 400));
        assertEquals(0, ScreenGeometry.filled(24, 5, 0));
        assertEquals(24, ScreenGeometry.filled(24, Integer.MAX_VALUE, Integer.MAX_VALUE));
    }

    @Test
    void eachDirectionShowsItsOwnPart() {
        assertEquals(new ScreenGeometry.Cut(0, 0, 0, 0, 6, 16), ScreenGeometry.cut(ScreenDefinition.BarDirection.RIGHT, 24, 16, 1, 4));
        assertEquals(new ScreenGeometry.Cut(18, 0, 18, 0, 6, 16), ScreenGeometry.cut(ScreenDefinition.BarDirection.LEFT, 24, 16, 1, 4));
        assertEquals(new ScreenGeometry.Cut(0, 10, 0, 10, 14, 4), ScreenGeometry.cut(ScreenDefinition.BarDirection.UP, 14, 14, 1, 4));
        assertEquals(new ScreenGeometry.Cut(0, 0, 0, 0, 14, 4), ScreenGeometry.cut(ScreenDefinition.BarDirection.DOWN, 14, 14, 1, 4));
        assertFalse(ScreenGeometry.cut(ScreenDefinition.BarDirection.UP, 14, 14, 0, 4).drawn());
        assertEquals(ScreenGeometry.Cut.NONE, ScreenGeometry.cut(ScreenDefinition.BarDirection.RIGHT, 0, 16, 4, 4));
    }

    @Test
    void sourcesReadTheFurnaceValues() {
        int[] data = {1500, 1600, 100, 400};
        assertArrayEquals(new int[] {100, 400}, ScreenGeometry.values(ScreenDefinition.BarSource.PROGRESS, i -> data[i]));
        assertArrayEquals(new int[] {1500, 1600}, ScreenGeometry.values(ScreenDefinition.BarSource.FUEL, i -> data[i]));
    }

    @Test
    void aLayoutPlacesEveryPart() {
        ScreenDefinition screen = parse("""
                {"format": 1, "background": "a:gui/b", "title": {"x": 10, "y": 4, "colour": 255},
                 "slots": [{"role": "input", "index": 0, "x": 56, "y": 17}, {"role": "output", "index": 1, "x": 116, "y": 35}],
                 "bars": [{"source": "fuel", "x": 56, "y": 36, "picture": "a:gui/flame"},
                          {"source": "progress", "x": 79, "y": 34, "picture": "a:gui/missing", "direction": "left"}],
                 "labels": [{"text": "x", "x": 1, "y": 2}]}""");
        ScreenGeometry.Layout layout = ScreenGeometry.layout(screen,
                id -> id.getPath().equals("gui/flame") ? Optional.of(new int[] {14, 14}) : Optional.empty(), new ScreenGeometry.Point(100, 50));
        assertEquals(new ScreenGeometry.Rect(100, 50, 176, 166), layout.background());
        assertEquals(new ScreenGeometry.Point(110, 54), layout.title());
        assertEquals(Optional.of(new ScreenGeometry.Point(108, 122)), layout.inventoryLabel());
        assertEquals(new ScreenGeometry.Point(101, 52), layout.labels().getFirst());
        assertEquals(2 + 36, layout.slots().size());
        assertEquals(new ScreenGeometry.SlotPlace(SlotRole.OUTPUT, 1, 216, 85), layout.slots().get(1));
        assertEquals(new ScreenGeometry.SlotPlace(SlotRole.PLAYER_INVENTORY, 9, 108, 134), layout.slots().get(2));
        assertEquals(new ScreenGeometry.SlotPlace(SlotRole.PLAYER_HOTBAR, 0, 108, 192), layout.slots().get(29));
        assertEquals(new ScreenGeometry.Rect(156, 86, 14, 14), layout.bars().get(0).rect());
        assertEquals(ScreenDefinition.BarDirection.UP, layout.bars().get(0).direction());
        assertEquals(new ScreenGeometry.Rect(179, 84, 0, 0), layout.bars().get(1).rect(), "an unknown picture has no size");
        assertEquals(ScreenDefinition.BarDirection.LEFT, layout.bars().get(1).direction());
    }

    @Test
    void aHiddenInventoryHasNoLabelOrSlots() {
        ScreenDefinition screen = parse("""
                {"format": 1, "background": "a:b", "player_inventory": false, "size": {"width": 120, "height": 64},
                 "slots": [{"role": "storage", "index": 0, "x": 8, "y": 20}]}""");
        ScreenGeometry.Layout layout = ScreenGeometry.layout(screen, id -> Optional.empty(), new ScreenGeometry.Point(0, 0));
        assertTrue(layout.inventoryLabel().isEmpty());
        assertEquals(1, layout.slots().size());
    }

    @Test
    void aPngHeaderGivesItsSize() throws IOException {
        assertArrayEquals(new int[] {24, 16}, ScreenPictures.pngSize(new ByteArrayInputStream(png(24, 16))).orElseThrow());
        assertTrue(ScreenPictures.pngSize(new ByteArrayInputStream(new byte[] {1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16})).isEmpty());
    }

    @Test
    void aPictureIdIsItsTexture() {
        assertEquals("a:textures/gui/container/b.png",
                ScreenPictures.texture(net.minecraft.resources.Identifier.parse("a:gui/container/b")).toString());
    }

    /** The first bytes of a PNG of {@code width} by {@code height}: the signature and the IHDR chunk. */
    private static byte[] png(int width, int height) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        java.io.DataOutputStream data = new java.io.DataOutputStream(out);
        data.writeLong(0x89504E470D0A1A0AL);
        data.writeInt(13);
        ByteArrayOutputStream chunk = new ByteArrayOutputStream();
        java.io.DataOutputStream c = new java.io.DataOutputStream(chunk);
        c.writeInt(0x49484452);
        c.writeInt(width);
        c.writeInt(height);
        c.write(new byte[] {8, 6, 0, 0, 0});
        data.write(chunk.toByteArray());
        CRC32 crc = new CRC32();
        crc.update(chunk.toByteArray());
        data.writeInt((int) crc.getValue());
        return out.toByteArray();
    }
}
