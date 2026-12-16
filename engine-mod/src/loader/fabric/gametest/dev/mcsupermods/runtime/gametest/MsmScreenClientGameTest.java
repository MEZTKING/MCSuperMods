package dev.mcsupermods.runtime.gametest;

import com.mojang.blaze3d.platform.InputConstants;
import com.mojang.blaze3d.platform.NativeImage;
import dev.mcsupermods.runtime.client.ClientCalls;
import dev.mcsupermods.runtime.client.hud.HudLayout;
import dev.mcsupermods.runtime.client.screen.DrawnSlot;
import dev.mcsupermods.runtime.client.screen.MsmScreen;
import dev.mcsupermods.runtime.client.screen.ScreenGeometry;
import dev.mcsupermods.runtime.loader.ScreenDefinition;
import dev.mcsupermods.runtime.registry.container.SlotRole;
import dev.mcsupermods.runtime.registry.machine.MsmMachineBlockEntity;
import dev.mcsupermods.runtime.registry.screen.MsmScreenMenu;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.IntPredicate;
import net.fabricmc.fabric.api.client.gametest.v1.FabricClientGameTest;
import net.fabricmc.fabric.api.client.gametest.v1.context.ClientGameTestContext;
import net.fabricmc.fabric.api.client.gametest.v1.context.TestServerContext;
import net.fabricmc.fabric.api.client.gametest.v1.context.TestSingleplayerContext;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.Minecraft;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.client.input.MouseButtonInfo;
import net.minecraft.core.BlockPos;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.block.Blocks;

/**
 * Client GameTest for project screens drawn on the client (ADR 0142 D2, B1004), run by
 * {@code ./gradlew runClientGameTest [-Pmc=26.4]} (headless: {@code SDL_VIDEO_FORCE_EGL=1 LIBGL_ALWAYS_SOFTWARE=1
 * xvfb-run -a -s "-screen 0 1280x720x24"}). Three blocks on a stone pad, opened with the use key as a player does:
 * {@code screen_kiln} (a fuel machine with the screen {@code kiln}: input, fuel, output, a progress arrow and a fuel
 * flame, a coloured title and two labels, one a language key), {@code screen_satchel} (a two-row container with the
 * screen {@code satchel}, 196 by 200, the inventory and title moved) and {@code screen_bare} (a hopper layout with the
 * screen {@code bare}, the inventory hidden). The same three definitions are the samples of
 * {@code fixtures/screen-layout/golden.json}.
 *
 * <p>Checked on both versions: the screen is {@link MsmScreen}; its background's corner, every slot's place (26.3 from
 * the slots, 26.4 from the slot widgets, which are grouped by section) and every word are where {@link ScreenGeometry}
 * puts them at the game's GUI size, at GUI scales 2 and 1; a shift-click given to the screen at the drawn place of a
 * hotbar slot moves its items into the kiln's input on the server (given to the screen itself: Fabric's simulated
 * mouse sends no modifiers, so it cannot shift-click); the screenshot holds the background's own
 * colour (a pixel count of MSM's
 * test pictures, never of Mojang's); after the kiln starts, its arrow's pixels match the drawn cut and grow after 100
 * ticks of work, and the fuel flame shows. No screenshot is committed.
 */
public class MsmScreenClientGameTest implements FabricClientGameTest {
    private static final int Y = 100;
    private static final BlockPos KILN = new BlockPos(4, Y, 4);
    private static final BlockPos SATCHEL = new BlockPos(6, Y, 4);
    private static final BlockPos BARE = new BlockPos(8, Y, 4);
    /** The test pictures' colours ({@code assets/msm_test/textures/gui/}). */
    private static final int KILN_PANEL = 0x6A2C91;
    private static final int SATCHEL_PANEL = 0x2C8C5A;
    private static final int BARE_PANEL = 0x8C2C4A;
    private static final int ARROW = 0x19D9C2;
    private static final int FLAME = 0xF2E205;

    private static Identifier id(String path) {
        return Identifier.fromNamespaceAndPath("msm_test", path);
    }

    private static void check(boolean condition, String message) {
        if (!condition) {
            throw new AssertionError(message);
        }
    }

    private static String version() {
        return FabricLoader.getInstance().getModContainer("minecraft").orElseThrow().getMetadata().getVersion().getFriendlyString()
                .replaceAll("[^A-Za-z0-9.]+", "_");
    }

    @Override
    public void runTest(ClientGameTestContext context) {
        String mc = version();
        try (TestSingleplayerContext world = context.worldBuilder().create()) {
            TestServerContext server = world.getServer();
            server.runCommand("time set noon");
            server.runCommand("weather clear");
            server.runOnServer(s -> {
                ServerLevel level = s.overworld();
                for (int x = -2; x <= 12; x++) {
                    for (int z = -2; z <= 12; z++) {
                        level.setBlock(new BlockPos(x, Y - 1, z), Blocks.STONE.defaultBlockState(), 2);
                        for (int y = Y; y <= Y + 4; y++) {
                            level.setBlock(new BlockPos(x, y, z), Blocks.AIR.defaultBlockState(), 2);
                        }
                    }
                }
                level.setBlock(KILN, BuiltInRegistries.BLOCK.getValue(id("screen_kiln")).defaultBlockState(), 3);
                level.setBlock(SATCHEL, BuiltInRegistries.BLOCK.getValue(id("screen_satchel")).defaultBlockState(), 3);
                level.setBlock(BARE, BuiltInRegistries.BLOCK.getValue(id("screen_bare")).defaultBlockState(), 3);
                ServerPlayer p = s.getPlayerList().getPlayers().getFirst();
                p.setGameMode(GameType.SURVIVAL);
                p.getInventory().clearContent();
                p.getInventory().setItem(1, new ItemStack(Items.COBBLESTONE, 8));
                p.getInventory().setSelectedSlot(0);
            });
            server.runCommand(String.format(Locale.ROOT, "tp @a %.2f %d %.2f 180 30", 6.5, Y, 7.5));
            context.waitTicks(10);
            ClientTestCalls.waitForChunksRender(world);
            context.runOnClient(client -> ClientTestCalls.clearToasts(client));
            kiln(context, server, mc);
            satchel(context, mc);
            bare(context, mc);
        }
    }

    // ---- opening and checking ----

    /** Looks at {@code pos}, presses the use key and waits for our screen of {@code screenId}. */
    private static void open(ClientGameTestContext context, BlockPos pos, String screenId) {
        ClientTestCalls.lookAt(context, pos);
        context.waitTicks(2);
        context.getInput().pressKey(o -> o.keyUse);
        context.waitForScreen(MsmScreen.class);
        context.waitTicks(5);
        Identifier opened = context.computeOnClient(mc -> screen(mc).getMenu().screenId());
        check(opened.equals(id(screenId)), "the screen opened is " + opened + ", not " + id(screenId));
        context.getInput().setCursorPos(0, 0);
        context.waitTicks(2);
    }

    private static void close(ClientGameTestContext context) {
        context.runOnClient(mc -> mc.player.closeContainer());
        context.waitTicks(3);
    }

    private static MsmScreen screen(Minecraft mc) {
        check(ClientCalls.screen(mc) instanceof MsmScreen, "the open screen is " + ClientCalls.screen(mc));
        return (MsmScreen) ClientCalls.screen(mc);
    }

    /** The section 26.4 gives a slot of {@code role} (B1000 CS3). */
    private static String section(SlotRole role) {
        return switch (role) {
            case STORAGE -> "CONTAINER";
            case INPUT -> "INPUT";
            case FUEL -> "FUEL";
            case OUTPUT -> "RESULT";
            case PLAYER_INVENTORY -> "INVENTORY";
            case PLAYER_HOTBAR -> "HOTBAR";
        };
    }

    /**
     * The open screen's corner, slots and words are where {@link ScreenGeometry} puts them at the game's GUI size; returns
     * the layout.
     */
    private static ScreenGeometry.Layout placed(Minecraft mc, String what) {
        MsmScreen screen = screen(mc);
        ScreenDefinition definition = screen.getMenu().screen().orElseThrow(() -> new AssertionError(what + ": the client has no definition"));
        int scale = mc.getWindow().getGuiScale();
        int guiWidth = mc.getWindow().getGuiScaledWidth();
        int guiHeight = mc.getWindow().getGuiScaledHeight();
        check(guiWidth == HudLayout.guiSize(mc.getWindow().getWidth(), scale) && guiHeight == HudLayout.guiSize(mc.getWindow().getHeight(), scale),
                what + ": the GUI is " + guiWidth + " by " + guiHeight + " at scale " + scale + " of a " + mc.getWindow().getWidth() + " by "
                        + mc.getWindow().getHeight() + " window, not ceil(window / scale)");
        ScreenGeometry.Point origin = ScreenGeometry.origin(guiWidth, guiHeight, definition.size());
        ScreenGeometry.Layout layout = screen.layout().orElseThrow();
        check(layout.origin().equals(origin), what + ": the screen's corner is " + layout.origin() + ", not " + origin + " at scale " + scale);
        MsmScreen.Drawn drawn = screen.drawn();
        check(drawn.background().equals(layout.background()), what + ": the background was drawn at " + drawn.background() + ", not "
                + layout.background());

        List<DrawnSlot> slots = screen.drawnSlots();
        check(slots.size() == layout.slots().size(), what + ": " + slots.size() + " slots drawn, the layout has " + layout.slots().size());
        Map<String, Integer> groups = new HashMap<>();
        for (DrawnSlot slot : slots) {
            ScreenGeometry.SlotPlace want = layout.slots().get(slot.menuIndex());
            check(slot.x() == want.x() && slot.y() == want.y(), what + ": menu slot " + slot.menuIndex() + " (" + want.role() + " "
                    + want.index() + ") is at " + slot.x() + ", " + slot.y() + ", not " + want.x() + ", " + want.y());
            if (!slot.section().isEmpty()) {
                check(slot.section().equals(section(want.role())), what + ": menu slot " + slot.menuIndex() + " is in section "
                        + slot.section() + ", not " + section(want.role()));
                Integer group = groups.putIfAbsent(slot.section(), slot.group());
                check(group == null || group == slot.group(), what + ": the " + slot.section() + " slots are in more than one widget group");
            }
        }
        check(groups.size() == groups.values().stream().distinct().count(), what + ": two sections share a widget group: " + groups);

        List<MsmScreen.Text> texts = drawn.texts();
        int expected = 1 + (layout.inventoryLabel().isPresent() ? 1 : 0) + definition.labels().size();
        check(texts.size() == expected, what + ": " + texts.size() + " lines drawn, not " + expected + ": " + texts);
        check(texts.get(0).x() == layout.title().x() && texts.get(0).y() == layout.title().y()
                && texts.get(0).rgb() == definition.title().colour(), what + ": the title " + texts.get(0) + ", not at " + layout.title());
        int i = 1;
        if (layout.inventoryLabel().isPresent()) {
            ScreenGeometry.Point at = layout.inventoryLabel().get();
            check(texts.get(1).x() == at.x() && texts.get(1).y() == at.y(), what + ": the inventory label " + texts.get(1) + ", not at " + at);
            i = 2;
        }
        for (int l = 0; l < definition.labels().size(); l++, i++) {
            ScreenGeometry.Point at = layout.labels().get(l);
            check(texts.get(i).x() == at.x() && texts.get(i).y() == at.y() && texts.get(i).rgb() == definition.labels().get(l).colour(),
                    what + ": label " + l + " " + texts.get(i) + ", not at " + at);
        }
        return layout;
    }

    // ---- pixels ----

    private static boolean near(int rgb, int want) {
        return Math.abs(((rgb >> 16) & 255) - ((want >> 16) & 255)) <= 6 && Math.abs(((rgb >> 8) & 255) - ((want >> 8) & 255)) <= 6
                && Math.abs((rgb & 255) - (want & 255)) <= 6;
    }

    private static int count(Path path, IntPredicate rgb) {
        try (InputStream in = Files.newInputStream(path); NativeImage image = NativeImage.read(in)) {
            int n = 0;
            for (int y = 0; y < image.getHeight(); y++) {
                for (int x = 0; x < image.getWidth(); x++) {
                    if (rgb.test(image.getPixel(x, y) & 0xFFFFFF)) {
                        n++;
                    }
                }
            }
            return n;
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    /** Pixels of {@code colour} (RGB; {@code NativeImage.getPixel} gives ARGB). */
    private static int count(Path path, int colour) {
        return count(path, p -> near(p, colour));
    }

    /** The background's own colour covers at least {@code share} of its area in the screenshot. */
    private static void background(ClientGameTestContext context, Path shot, int colour, double share, String what) {
        int[] size = context.computeOnClient(mc -> {
            MsmScreen.Drawn drawn = screen(mc).drawn();
            return new int[] {drawn.background().width(), drawn.background().height(), mc.getWindow().getGuiScale()};
        });
        int area = size[0] * size[1] * size[2] * size[2];
        int pixels = count(shot, colour);
        check(pixels >= area * share && pixels <= area, what + ": " + pixels + " pixels of the background's colour, area " + area);
    }

    // ---- the three screens ----

    private static void kiln(ClientGameTestContext context, TestServerContext server, String mc) {
        open(context, KILN, "kiln");
        ScreenGeometry.Layout layout = context.computeOnClient(c -> placed(c, "kiln"));
        context.runOnClient(c -> {
            List<MsmScreen.Text> texts = screen(c).drawn().texts();
            check(texts.get(2).text().equals("Heat"), "the plain label reads " + texts.get(2).text());
            check(!texts.get(3).text().equals("container.furnace") && !texts.get(3).text().isEmpty(),
                    "the language key label was not translated: " + texts.get(3).text());
        });
        Path empty = context.takeScreenshot("msm_screen_kiln_empty_" + mc);
        background(context, empty, KILN_PANEL, 0.4, "kiln");
        check(count(empty, ARROW) == 0 && count(empty, FLAME) == 0, "an idle kiln draws its bars");

        // A shift-click at the drawn place of hotbar slot 1 moves the cobblestone into the input.
        ScreenGeometry.SlotPlace hotbar = layout.slots().stream().filter(s -> s.role() == SlotRole.PLAYER_HOTBAR && s.index() == 1)
                .findFirst().orElseThrow();
        double[] cursor = context.computeOnClient(c -> {
            int scale = c.getWindow().getGuiScale();
            return new double[] {(hotbar.x() + 8) * (double) scale, (hotbar.y() + 8) * (double) scale};
        });
        // The cursor goes to the drawn place, then the screen gets the click itself, so the screen's own hit test finds
        // the slot (26.3 by the slots, 26.4 by the slot widgets). Fabric's simulated mouse sends every click with no
        // modifiers, so it cannot shift-click; both versions number buttons from 1 and shift is MOD_SHIFT (InputConstants).
        context.getInput().setCursorPos(cursor[0], cursor[1]);
        context.getInput().holdShift();
        context.waitTicks(2);
        context.runOnClient(c -> {
            MouseButtonEvent click = new MouseButtonEvent(hotbar.x() + 8, hotbar.y() + 8,
                    new MouseButtonInfo(InputConstants.MOUSE_BUTTON_LEFT, InputConstants.MOD_SHIFT));
            screen(c).mouseClicked(click, false);
            screen(c).mouseReleased(click);
        });
        context.getInput().releaseShift();
        context.waitTicks(5);
        String client = context.computeOnClient(c -> "carried " + screen(c).getMenu().getCarried() + ", hotbar 1 "
                + c.player.getInventory().getItem(1) + ", input " + screen(c).getMenu().getSlot(0).getItem());
        context.takeScreenshot("msm_screen_kiln_clicked_" + mc);
        server.runOnServer(s -> {
            MsmMachineBlockEntity kiln = (MsmMachineBlockEntity) s.overworld().getBlockEntity(KILN);
            check(kiln.getItem(0).is(Items.COBBLESTONE) && kiln.getItem(0).getCount() == 8, "the shift-click moved "
                    + kiln.getItem(0) + " into the input; on the client: " + client);
            kiln.setItem(1, new ItemStack(Items.COAL));
        });
        context.getInput().setCursorPos(0, 0);
        context.waitTicks(5);
        int[] start = bars(context, "msm_screen_kiln_start_" + mc);
        context.waitTicks(100);
        int[] working = bars(context, "msm_screen_kiln_working_" + mc);
        check(working[0] > start[0], "the arrow did not grow in 100 ticks: " + start[0] + " then " + working[0] + " pixels");
        check(working[1] > 0, "the fuel flame is not drawn while the kiln burns");

        scales(context, "kiln");
        close(context);
    }

    /**
     * Screenshot: the arrow's and flame's pixels, each checked against the cut the screen drew for the menu's values
     * (the drawn cut times the GUI scale squared).
     */
    private static int[] bars(ClientGameTestContext context, String name) {
        int[] want = context.computeOnClient(c -> {
            MsmScreen screen = screen(c);
            MsmScreenMenu menu = screen.getMenu();
            ScreenGeometry.Layout layout = screen.layout().orElseThrow();
            MsmScreen.Drawn drawn = screen.drawn();
            int scale = c.getWindow().getGuiScale();
            int[] out = new int[2];
            for (int b = 0; b < 2; b++) {
                ScreenGeometry.BarPlace bar = layout.bars().get(b);
                int[] values = ScreenGeometry.values(bar.source(), menu::value);
                ScreenGeometry.Cut cut = ScreenGeometry.cut(bar.direction(), bar.rect().width(), bar.rect().height(), values[0], values[1]);
                ScreenGeometry.Rect at = drawn.bars().get(b);
                check(at.width() == cut.width() && at.height() == cut.height(), "bar " + b + " drew " + at + " for " + values[0] + " of "
                        + values[1] + ", not " + cut);
                out[b] = cut.width() * cut.height() * scale * scale;
            }
            return out;
        });
        Path shot = context.takeScreenshot(name);
        int arrow = count(shot, ARROW);
        int flame = count(shot, FLAME);
        // The values may move by a tick between the drawn frame and the screenshot: allow one pixel row or column.
        check(Math.abs(arrow - want[0]) <= 16 * 4 + 4, name + ": " + arrow + " arrow pixels, the drawn cut has " + want[0]);
        check(Math.abs(flame - want[1]) <= 14 * 4 + 4, name + ": " + flame + " flame pixels, the drawn cut has " + want[1]);
        return new int[] {arrow, flame};
    }

    /** At GUI scales 1 and 2 the screen is re-laid out where {@link ScreenGeometry} puts it; the scale is put back after. */
    private static void scales(ClientGameTestContext context, String what) {
        int original = context.computeOnClient(c -> c.options.guiScale().get());
        for (int scale : new int[] {1, 2}) {
            context.runOnClient(c -> {
                c.options.guiScale().set(scale);
                ClientTestCalls.resizeGui(c);
            });
            context.waitTicks(3);
            context.runOnClient(c -> {
                check(c.getWindow().getGuiScale() == scale, "the GUI scale is " + c.getWindow().getGuiScale() + ", not " + scale);
                placed(c, what + " at scale " + scale);
            });
        }
        context.runOnClient(c -> {
            c.options.guiScale().set(original);
            ClientTestCalls.resizeGui(c);
        });
        context.waitTicks(3);
    }

    private static void satchel(ClientGameTestContext context, String mc) {
        open(context, SATCHEL, "satchel");
        context.runOnClient(c -> {
            ScreenGeometry.Layout layout = placed(c, "satchel");
            check(layout.inventoryLabel().isPresent(), "the satchel has no inventory label");
            ScreenGeometry.Point label = layout.inventoryLabel().get();
            check(label.x() - layout.origin().x() == 18 && label.y() - layout.origin().y() == 118 - ScreenGeometry.INVENTORY_LABEL_ABOVE,
                    "the satchel's inventory label is at " + label + " from " + layout.origin());
            check(screen(c).drawnSlots().size() == 18 + 36, "the satchel shows " + screen(c).drawnSlots().size() + " slots");
        });
        background(context, context.takeScreenshot("msm_screen_satchel_" + mc), SATCHEL_PANEL, 0.4, "satchel");
        close(context);
    }

    private static void bare(ClientGameTestContext context, String mc) {
        open(context, BARE, "bare");
        context.runOnClient(c -> {
            ScreenGeometry.Layout layout = placed(c, "bare");
            check(layout.inventoryLabel().isEmpty(), "the bare screen draws an inventory label");
            check(screen(c).drawnSlots().size() == 5, "the bare screen shows " + screen(c).drawnSlots().size() + " slots, not its 5");
            check(screen(c).drawn().texts().size() == 1, "the bare screen draws " + screen(c).drawn().texts());
        });
        background(context, context.takeScreenshot("msm_screen_bare_" + mc), BARE_PANEL, 0.4, "bare");
        close(context);
    }
}
