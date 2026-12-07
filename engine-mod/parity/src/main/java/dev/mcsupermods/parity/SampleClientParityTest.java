package dev.mcsupermods.parity;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.nbt.CompoundTag;
import net.minecraft.network.protocol.Packet;
import net.minecraft.network.protocol.game.ClientboundBlockEntityDataPacket;
import net.minecraft.network.protocol.game.ClientboundSystemChatPacket;
import net.minecraft.resources.Identifier;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.Container;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntitySpawnReason;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.EntityTypes;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.entity.projectile.arrow.AbstractArrow;
import net.minecraft.world.entity.projectile.throwableitemprojectile.ThrowableItemProjectile;
import net.minecraft.world.inventory.AbstractContainerMenu;
import net.minecraft.world.inventory.ChestMenu;
import net.minecraft.world.inventory.ContainerInput;
import net.minecraft.world.inventory.Slot;
import net.minecraft.world.item.BucketItem;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.ChunkPos;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.HopperBlock;
import net.minecraft.world.level.block.Portal;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.entity.HopperBlockEntity;
import net.minecraft.world.level.block.state.properties.BlockStateProperties;
import net.minecraft.world.level.material.Fluid;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.Vec3;

/**
 * Behaviour parity over {@code fixtures/sample-client} (namespace {@code msm_sample_client}, the client batch, ADR 0142),
 * against vanilla and Fabric API only (ADR 0033 D5): every check goes through vanilla types ({@link Container}, vanilla
 * menus and {@link Slot}s, {@link Portal}, hoppers, arrows, thrown items), vanilla calls ({@code useItemOn},
 * {@code clicked} with {@link ContainerInput#QUICK_MOVE}), commands, the packets a joined player is sent
 * ({@link ParityEars}) and the chat lines of the sample script ({@link ParityChat}). What only a client shows (the
 * screens drawn, the lid swinging, the fog, the emitters, the wand's sparkles, the trail, the portal's overlay) is in the
 * fixture's README and the runtime's client GameTests. Run with {@code --gametest-filter msm_parity_tests:sample_client_*}.
 *
 * <ul>
 *   <li>Screens of their own (D1, D2): the tool crate's 27 slots and the alloy furnace's 4 in a menu that is not a
 *       vanilla chest or furnace; shift-clicks into the inputs, the fuel and out of the output.</li>
 *   <li>Machines (D3): the alloy furnace's two-input recipe fed and emptied by hoppers; the crusher's byproduct and its
 *       slot roles read by the script ({@code Container.role}).</li>
 *   <li>Displays (D4): the pedestal takes and gives an item and sends the shown slot to a player tracking it; the room of
 *       200 pedestals; the lid chest opens, and its {@code on_open} plays the bounce ({@code World.playBlockAnimation}).</li>
 *   <li>Mobs (D5 to D7): both archers spawn with their launchers, draw them for their charge and loose one arrow; the
 *       captain variant is set from chat ({@code setVariant}) and makes the archer a quarter taller.</li>
 *   <li>Fluid, portal, throwable (D8 to D10): the bog water and its bucket, the sea portal with no vanilla transition,
 *       the smoke bomb's throw.</li>
 * </ul>
 */
public class SampleClientParityTest {
    static {
        ParityChat.register();
    }

    private static final String NAMESPACE = "msm_sample_client";
    private static final String ARENA = "msm_parity_tests:arena";
    private static final BlockPos AT = new BlockPos(2, 2, 2);
    private static final BlockPos WEST = new BlockPos(1, 1, 5);

    private static final List<String> BLOCKS = List.of("alloy_furnace", "display_pedestal", "lid_chest", "sea_portal",
            "stone_crusher", "tool_crate");
    private static final List<String> ENTITIES = List.of("camp_archer", "crossbow_archer");
    private static final List<String> ITEMS = List.of("smoke_bomb", "sparkling_wand", "bog_water_bucket",
            "camp_archer_spawn_egg", "crossbow_archer_spawn_egg");

    private static final String LID_BOUNCES = "The lid chest bounces: true, its first slot is storage.";
    private static final String CRUSHER_FINISHES = "The crusher finishes; its slots are input, fuel, output, output.";
    private static final Pattern CAPTAIN = Pattern.compile("Captain called: true \\(was (default|variant_1|variant_2|captain), now captain\\)\\.");

    // The alloy furnace: inputs 0 and 1, fuel 2, output 3; the crusher: input 0, fuel 1, outputs 2 and 3.
    private static final int ALLOY_FUEL = 2;
    private static final int ALLOY_OUTPUT = 3;
    private static final int CRUSHER_FUEL = 1;

    private static Identifier id(String path) {
        return Identifier.fromNamespaceAndPath(NAMESPACE, path);
    }

    private static Block block(GameTestHelper helper, String path) {
        helper.assertTrue(BuiltInRegistries.BLOCK.containsKey(id(path)), "block " + id(path) + " is not registered");
        return BuiltInRegistries.BLOCK.getValue(id(path));
    }

    private static Item item(GameTestHelper helper, String path) {
        helper.assertTrue(BuiltInRegistries.ITEM.containsKey(id(path)), "item " + id(path) + " is not registered");
        return BuiltInRegistries.ITEM.getValue(id(path));
    }

    @SuppressWarnings("unchecked")
    private static EntityType<Mob> type(GameTestHelper helper, String path) {
        helper.assertTrue(BuiltInRegistries.ENTITY_TYPE.containsKey(id(path)), "entity type " + id(path) + " is not registered");
        return (EntityType<Mob>) BuiltInRegistries.ENTITY_TYPE.getValue(id(path));
    }

    private static Container place(GameTestHelper helper, BlockPos rel, String path) {
        helper.setBlock(rel, block(helper, path));
        BlockEntity be = helper.getLevel().getBlockEntity(helper.absolutePos(rel));
        helper.assertTrue(be instanceof Container, path + " has no Container block entity: " + be);
        return (Container) be;
    }

    /** A player in the level beside {@code AT} (inside the container interaction range). */
    @SuppressWarnings("removal") // the only GameTestHelper player that is in the level; no replacement in 26.3
    private static ServerPlayer player(GameTestHelper helper, GameType mode) {
        ServerPlayer player = helper.makeMockServerPlayerInLevel();
        player.setGameMode(mode);
        player.setPos(helper.absoluteVec(new Vec3(AT.getX() + 0.5, AT.getY(), AT.getZ() + 2.5)));
        return player;
    }

    private static void leave(GameTestHelper helper, ServerPlayer player) {
        player.closeContainer();
        helper.getLevel().getServer().getPlayerList().remove(player);
    }

    /** A right-click on the top of the block at {@code rel} with the main hand, as the network handler does. */
    private static InteractionResult use(GameTestHelper helper, ServerPlayer player, BlockPos rel) {
        BlockPos abs = helper.absolutePos(rel);
        BlockHitResult hit = new BlockHitResult(Vec3.atCenterOf(abs).add(0, 0.5, 0), Direction.UP, abs, false);
        return player.gameMode.useItemOn(player, helper.getLevel(), player.getItemInHand(InteractionHand.MAIN_HAND),
                InteractionHand.MAIN_HAND, hit);
    }

    /** Runs {@code command} as the server at {@code rel} and returns its result (-1 when it failed). */
    private static int command(GameTestHelper helper, BlockPos rel, String command) {
        ServerLevel level = helper.getLevel();
        int[] result = {-1};
        CommandSourceStack source = level.getServer().createCommandSourceStack().withLevel(level)
                .withPosition(Vec3.atBottomCenterOf(helper.absolutePos(rel))).withSuppressedOutput()
                .withCallback((success, value) -> result[0] = success ? value : -1);
        level.getServer().getCommands().performPrefixedCommand(source, command);
        return result[0];
    }

    private static int count(Container c, int slot, Item item) {
        ItemStack stack = c.getItem(slot);
        return stack.is(item) ? stack.getCount() : 0;
    }

    /** The menu index of {@code container}'s slot {@code slot}, -1 when the menu has none. */
    private static int menuIndex(AbstractContainerMenu menu, Container container, int slot) {
        for (int i = 0; i < menu.slots.size(); i++) {
            Slot s = menu.slots.get(i);
            if (s.container == container && s.getContainerSlot() == slot) {
                return i;
            }
        }
        return -1;
    }

    private static int inMenuSlots(AbstractContainerMenu menu, Container container) {
        return (int) menu.slots.stream().filter(s -> s.container == container).count();
    }

    /** {@code ears.player} tracks the chunks around it, every chunk sent and acknowledged, as a joined player's would. */
    private static void track(GameTestHelper helper, ParityEars ears) {
        ServerPlayer p = ears.player;
        helper.getLevel().getChunkSource().move(p);
        for (int i = 0; i < 250; i++) {
            p.connection.chunkSender.sendNextChunks(p);
            p.connection.chunkSender.onChunkBatchReceivedByClient(64f);
            if (i > 50 && !p.connection.chunkSender.isPending(ChunkPos.containing(p.blockPosition()).pack())) {
                break;
            }
        }
        ears.packets();
    }

    private static List<CompoundTag> dataPackets(GameTestHelper helper, List<Packet<?>> packets, BlockPos rel) {
        BlockPos abs = helper.absolutePos(rel);
        List<CompoundTag> out = new ArrayList<>();
        for (Packet<?> packet : packets) {
            if (packet instanceof ClientboundBlockEntityDataPacket data && data.getPos().equals(abs)) {
                out.add(data.getTag());
            }
        }
        return out;
    }

    private static List<String> systemLines(List<Packet<?>> packets) {
        List<String> out = new ArrayList<>();
        for (Packet<?> packet : packets) {
            if (packet instanceof ClientboundSystemChatPacket chat && !chat.overlay()) {
                out.add(chat.content().getString());
            }
        }
        return out;
    }

    // Registration

    /** Every block, mob and item of the fixture is registered; the machines and containers carry their slots. */
    @GameTest
    public void everythingIsRegisteredWithItsSlots(GameTestHelper helper) {
        for (String path : BLOCKS) {
            block(helper, path);
        }
        for (String path : ENTITIES) {
            type(helper, path);
        }
        for (String path : ITEMS) {
            item(helper, path);
        }
        record Slots(String path, int slots) {}
        for (Slots s : List.of(new Slots("alloy_furnace", 4), new Slots("stone_crusher", 4), new Slots("tool_crate", 27),
                new Slots("lid_chest", 27), new Slots("display_pedestal", 1))) {
            helper.assertValueEqual(place(helper, AT, s.path()).getContainerSize(), s.slots(), s.path() + " slots");
            helper.setBlock(AT, Blocks.AIR);
        }
        helper.assertTrue(block(helper, "alloy_furnace").defaultBlockState().hasProperty(BlockStateProperties.LIT),
                "the alloy furnace has no lit property");
        helper.assertTrue(block(helper, "lid_chest").defaultBlockState().hasProperty(BlockStateProperties.OPEN),
                "the lid chest has no open property");
        helper.succeed();
    }

    // Screens of their own (ADR 0142 D1, D2)

    /** The tool crate and the alloy furnace open a menu of their own: their slots and the player's 36, no vanilla menu. */
    @GameTest
    public void ownScreensOpenTheirOwnMenus(GameTestHelper helper) {
        ServerPlayer player = player(helper, GameType.SURVIVAL);
        try {
            record Case(String path, int slots) {}
            for (Case c : List.of(new Case("tool_crate", 27), new Case("alloy_furnace", 4), new Case("stone_crusher", 4))) {
                Container container = place(helper, AT, c.path());
                helper.assertTrue(use(helper, player, AT).consumesAction(), c.path() + ": using it did nothing");
                AbstractContainerMenu menu = player.containerMenu;
                helper.assertTrue(menu != player.inventoryMenu, c.path() + " opened no menu");
                helper.assertFalse(menu instanceof ChestMenu, c.path() + " opened a vanilla chest menu");
                Identifier type = BuiltInRegistries.MENU.getKey(menu.getType());
                // msm_runtime:screen in the content jar; the ejected mod registers its own (not vanilla's either way).
                helper.assertTrue(type != null && !type.getNamespace().equals("minecraft"), c.path() + ": menu type " + type);
                helper.assertValueEqual(inMenuSlots(menu, container), c.slots(), c.path() + " block slots in the menu");
                helper.assertValueEqual(inMenuSlots(menu, player.getInventory()), 36, c.path() + " player slots in the menu");
                player.closeContainer();
                helper.setBlock(AT, Blocks.AIR);
            }
        } finally {
            leave(helper, player);
        }
        helper.succeed();
    }

    /**
     * Shift-clicks in the alloy furnace's screen: copper goes to the first input, coal to the fuel, the output to the
     * player (B1000 CS5's order).
     */
    @GameTest
    public void shiftClicksFollowTheFurnaceOrder(GameTestHelper helper) {
        ServerPlayer player = player(helper, GameType.SURVIVAL);
        try {
            Container furnace = place(helper, AT, "alloy_furnace");
            player.getInventory().setItem(9, new ItemStack(Items.COPPER_INGOT, 16));
            player.getInventory().setItem(10, new ItemStack(Items.COAL, 8));
            use(helper, player, AT);
            AbstractContainerMenu menu = player.containerMenu;
            int copper = menuIndex(menu, player.getInventory(), 9);
            int coal = menuIndex(menu, player.getInventory(), 10);
            helper.assertTrue(copper >= 0 && coal >= 0, "the player's slots are not in the menu");
            menu.clicked(copper, 0, ContainerInput.QUICK_MOVE, player);
            helper.assertValueEqual(count(furnace, 0, Items.COPPER_INGOT), 16, "copper in the first input");
            helper.assertValueEqual(count(furnace, 1, Items.COPPER_INGOT), 0, "copper in the second input");
            menu.clicked(coal, 0, ContainerInput.QUICK_MOVE, player);
            helper.assertValueEqual(count(furnace, ALLOY_FUEL, Items.COAL), 8, "coal in the fuel slot");
            furnace.setItem(0, ItemStack.EMPTY);
            furnace.setItem(ALLOY_FUEL, ItemStack.EMPTY);
            furnace.setItem(ALLOY_OUTPUT, new ItemStack(Items.GOLD_INGOT, 2));
            int output = menuIndex(menu, furnace, ALLOY_OUTPUT);
            helper.assertTrue(output >= 0, "the output slot is not in the menu");
            menu.clicked(output, 0, ContainerInput.QUICK_MOVE, player);
            helper.assertTrue(furnace.getItem(ALLOY_OUTPUT).isEmpty(), "the output still holds " + furnace.getItem(ALLOY_OUTPUT));
            helper.assertValueEqual(player.getInventory().countItem(Items.GOLD_INGOT), 2, "gold ingots taken by the player");
        } finally {
            leave(helper, player);
        }
        helper.succeed();
    }

    // Machines (ADR 0142 D3)

    /**
     * Hoppers feed the alloy furnace (the top its inputs in order, the side its fuel) and empty its output: four copper
     * and a gold nugget make a gold ingot, which the hopper below takes.
     */
    @GameTest(structure = ARENA, maxTicks = 500)
    public void hoppersRunTheTwoInputMachine(GameTestHelper helper) {
        ServerLevel level = helper.getLevel();
        BlockPos at = new BlockPos(5, 2, 5);
        Container furnace = place(helper, at, "alloy_furnace");
        helper.setBlock(at.above(), Blocks.HOPPER.defaultBlockState().setValue(HopperBlock.FACING, Direction.DOWN));
        helper.setBlock(at.east(), Blocks.HOPPER.defaultBlockState().setValue(HopperBlock.FACING, Direction.WEST));
        helper.setBlock(at.below(), Blocks.HOPPER.defaultBlockState().setValue(HopperBlock.FACING, Direction.SOUTH));
        helper.setBlock(at.below().south(), Blocks.STONE);
        HopperBlockEntity above = (HopperBlockEntity) level.getBlockEntity(helper.absolutePos(at.above()));
        HopperBlockEntity side = (HopperBlockEntity) level.getBlockEntity(helper.absolutePos(at.east()));
        HopperBlockEntity below = (HopperBlockEntity) level.getBlockEntity(helper.absolutePos(at.below()));
        above.setItem(0, new ItemStack(Items.COPPER_INGOT, 4));
        above.setItem(1, new ItemStack(Items.GOLD_NUGGET));
        side.setItem(0, new ItemStack(Items.COAL));
        helper.succeedWhen(() -> {
            helper.assertValueEqual(below.countItem(Items.GOLD_INGOT), 1, "gold ingots in the hopper below");
            helper.assertValueEqual(count(furnace, 0, Items.COPPER_INGOT) + count(furnace, 1, Items.COPPER_INGOT), 0, "copper left");
            helper.assertValueEqual(count(furnace, 0, Items.GOLD_NUGGET) + count(furnace, 1, Items.GOLD_NUGGET), 0, "nuggets left");
        });
    }

    /**
     * The crusher makes three bone meal a bone and, half the time, two more (the byproduct); its {@code on_finish} script
     * reads the four slots' roles.
     */
    @GameTest(maxTicks = 400)
    public void crusherMakesItsByproductAndTheScriptReadsTheRoles(GameTestHelper helper) {
        int bones = 10;
        int mark = ParityChat.mark();
        Container crusher = place(helper, AT, "stone_crusher");
        crusher.setItem(0, new ItemStack(Items.BONE, bones));
        crusher.setItem(CRUSHER_FUEL, new ItemStack(Items.COAL));
        helper.succeedWhen(() -> {
            helper.assertTrue(crusher.getItem(0).isEmpty(), "bones left: " + crusher.getItem(0));
            int meal = count(crusher, 2, Items.BONE_MEAL) + count(crusher, 3, Items.BONE_MEAL);
            int extra = meal - 3 * bones;
            helper.assertTrue(extra >= 0 && extra <= 2 * bones && extra % 2 == 0,
                    "bone meal " + meal + " is not 3 a bone plus 2 for each byproduct");
            List<String> said = ParityChat.since(mark);
            helper.assertTrue(said.contains(CRUSHER_FINISHES), "no line '" + CRUSHER_FINISHES + "'; said " + said);
        });
    }

    // Displays (ADR 0142 D4)

    /**
     * The pedestal takes the held stack and gives it back to an empty hand; a player tracking the chunk is sent the shown
     * slot and nothing else.
     */
    @GameTest(maxTicks = 40)
    public void pedestalShowsItsItemToATrackingPlayer(GameTestHelper helper) {
        helper.setBlock(AT.below(), Blocks.STONE);
        Container pedestal = place(helper, AT, "display_pedestal");
        ServerPlayer player = player(helper, GameType.SURVIVAL);
        ParityEars ears = new ParityEars(helper, AT.east(3), GameType.SPECTATOR, "msm-pedestal-watcher");
        track(helper, ears);
        helper.runAfterDelay(2, () -> {
            ears.packets();
            player.setItemInHand(InteractionHand.MAIN_HAND, new ItemStack(Items.DIAMOND, 3));
            helper.assertTrue(use(helper, player, AT).consumesAction(), "using the pedestal with a diamond did nothing");
            helper.assertValueEqual(count(pedestal, 0, Items.DIAMOND), 3, "diamonds on the pedestal (the whole stack)");
            helper.assertTrue(player.getMainHandItem().isEmpty(), "the hand still holds " + player.getMainHandItem());
            helper.runAfterDelay(2, () -> {
                List<CompoundTag> sent = dataPackets(helper, ears.packets(), AT);
                helper.assertValueEqual(sent.size(), 1, "block entity data packets for the pedestal");
                CompoundTag tag = sent.getFirst();
                helper.assertValueEqual(tag.getListOrEmpty("Items").size(), 1, "shown stacks in " + tag);
                helper.assertTrue(tag.toString().contains("minecraft:diamond"), "the shown stack is not the diamond: " + tag);
                player.setItemInHand(InteractionHand.MAIN_HAND, ItemStack.EMPTY);
                use(helper, player, AT);
                helper.assertTrue(pedestal.getItem(0).isEmpty(), "the pedestal still holds " + pedestal.getItem(0));
                helper.assertValueEqual(player.getInventory().countItem(Items.DIAMOND), 3, "diamonds back with the player");
                ears.close();
                leave(helper, player);
                helper.succeed();
            });
        });
    }

    /**
     * {@code room_of_pedestals} fills 20 by 10 pedestals, each holding a diamond (run 40 blocks above the test, which
     * the room is far wider than; its chunks forced first (forcing chunks the test server already holds answers a
     * failure, so the result is not read, and nothing is unforced) and the room cleared after).
     */
    @GameTest(maxTicks = 100)
    public void roomOfPedestalsHoldsTwoHundredDiamonds(GameTestHelper helper) {
        ServerLevel level = helper.getLevel();
        Block pedestal = block(helper, "display_pedestal");
        BlockPos origin = helper.absolutePos(BlockPos.ZERO).above(40);
        String from = (origin.getX() + 2) + " " + (origin.getZ() + 2);
        String to = (origin.getX() + 23) + " " + (origin.getZ() + 13);
        command(helper, BlockPos.ZERO, "forceload add " + from + " " + to);
        helper.runAfterDelay(20, () -> {
            String at = origin.getX() + " " + origin.getY() + " " + origin.getZ();
            // A function without a return reports no success to the callback; the blocks are the check.
            command(helper, BlockPos.ZERO, "execute positioned " + at + " run function " + NAMESPACE + ":room_of_pedestals");
            int pedestals = 0;
            int diamonds = 0;
            for (BlockPos pos : BlockPos.betweenClosed(origin.offset(2, -1, 2), origin.offset(23, 1, 13))) {
                if (level.getBlockState(pos).is(pedestal)) {
                    pedestals++;
                    if (level.getBlockEntity(pos) instanceof Container c && c.getItem(0).is(Items.DIAMOND)) {
                        diamonds++;
                    }
                }
            }
            command(helper, BlockPos.ZERO, "fill " + (origin.getX() + 2) + " " + (origin.getY() - 1) + " " + (origin.getZ() + 2)
                    + " " + (origin.getX() + 23) + " " + origin.getY() + " " + (origin.getZ() + 13) + " minecraft:air");
            helper.assertValueEqual(pedestals, 200, "pedestals in the room");
            helper.assertValueEqual(diamonds, 200, "pedestals holding a diamond");
            helper.succeed();
        });
    }

    /** The lid chest opens a vanilla chest menu and is open while used; its {@code on_open} plays the bounce. */
    @GameTest
    public void lidChestOpensAndItsScriptPlaysTheBounce(GameTestHelper helper) {
        int mark = ParityChat.mark();
        Container chest = place(helper, AT, "lid_chest");
        ServerPlayer player = player(helper, GameType.SURVIVAL);
        try {
            helper.assertTrue(use(helper, player, AT).consumesAction(), "using the lid chest did nothing");
            helper.assertTrue(player.containerMenu instanceof ChestMenu, "the lid chest opened " + player.containerMenu);
            helper.assertValueEqual(inMenuSlots(player.containerMenu, chest), 27, "the lid chest's slots in the menu");
            helper.assertTrue(helper.getBlockState(AT).getValue(BlockStateProperties.OPEN), "the lid chest is not open");
            List<String> said = ParityChat.since(mark);
            helper.assertTrue(said.contains(LID_BOUNCES), "no line '" + LID_BOUNCES + "'; said " + said);
        } finally {
            leave(helper, player);
        }
        helper.succeed();
    }

    // Mobs (ADR 0142 D5 to D7)

    /** Both archers spawn holding their launchers; a summon with data keeps the variant it names. */
    @GameTest(structure = ARENA)
    public void archersSpawnWithTheirLaunchersAndVariants(GameTestHelper helper) {
        Mob bow = type(helper, "camp_archer").spawn(helper.getLevel(), helper.absolutePos(WEST), EntitySpawnReason.SPAWN_ITEM_USE);
        Mob crossbow = type(helper, "crossbow_archer").spawn(helper.getLevel(), helper.absolutePos(WEST.east(2)),
                EntitySpawnReason.SPAWN_ITEM_USE);
        helper.assertTrue(bow != null && crossbow != null, "an archer did not spawn");
        helper.assertTrue(bow.getMainHandItem().is(Items.BOW), "the camp archer holds " + bow.getMainHandItem());
        helper.assertTrue(crossbow.getMainHandItem().is(Items.CROSSBOW), "the crossbow archer holds " + crossbow.getMainHandItem());
        BlockPos summonAt = WEST.south(3);
        helper.assertTrue(command(helper, summonAt, "summon " + NAMESPACE + ":camp_archer ~ ~ ~ {Variant:\"variant_2\",NoAI:1b}") > 0,
                "/summon with a variant failed");
        helper.assertValueEqual(command(helper, summonAt, "execute if entity @e[type=" + NAMESPACE
                + ":camp_archer,distance=..1,nbt={Variant:\"variant_2\"}]"), 1, "summoned archers with variant_2");
        helper.succeed();
    }

    private static final class Use {
        long started = -1;
        long ended = -1;
        int ticksUsing;
        int arrowsWhileUsing;
        int arrowsAtEnd = -1;
    }

    private static int arrows(GameTestHelper helper, Mob shooter) {
        return helper.getLevel().getEntitiesOfClass(AbstractArrow.class, new AABB(shooter.blockPosition()).inflate(16),
                a -> a.getOwner() == shooter).size();
    }

    /** Records the first use of the launcher of the archer {@code path} aiming at a pig. */
    private static Use watchFirstUse(GameTestHelper helper, String path) {
        Mob pig = helper.spawnWithNoFreeWill(EntityTypes.PIG, WEST.east(6));
        Mob archer = type(helper, path).spawn(helper.getLevel(), helper.absolutePos(WEST), EntitySpawnReason.SPAWN_ITEM_USE);
        helper.assertTrue(archer != null, "no " + path + " spawned");
        archer.setTarget(pig);
        Use use = new Use();
        helper.onEachTick(() -> {
            if (use.ended >= 0) {
                return;
            }
            if (archer.isUsingItem()) {
                if (use.started < 0) {
                    use.started = helper.getTick();
                }
                use.ticksUsing = archer.getTicksUsingItem();
                use.arrowsWhileUsing = Math.max(use.arrowsWhileUsing, arrows(helper, archer));
            } else if (use.started >= 0) {
                use.ended = helper.getTick();
                use.arrowsAtEnd = arrows(helper, archer);
            }
        });
        return use;
    }

    /** The camp archer draws its bow for its charge (20 ticks) and looses one arrow at the end. */
    @GameTest(structure = ARENA, maxTicks = 160)
    public void campArcherDrawsItsBowThenLoosesOneArrow(GameTestHelper helper) {
        Use use = watchFirstUse(helper, "camp_archer");
        helper.succeedWhen(() -> {
            helper.assertTrue(use.ended >= 0, "the bow was never drawn and put down (started " + use.started + ")");
            helper.assertTrue(use.ticksUsing >= 18 && use.ticksUsing <= 21, "the bow was drawn " + use.ticksUsing + " ticks");
            helper.assertValueEqual(use.arrowsWhileUsing, 0, "arrows before the end of the charge");
            helper.assertValueEqual(use.arrowsAtEnd, 1, "arrows when the draw ended");
        });
    }

    /** The crossbow archer charges its crossbow (25 ticks) and shoots one arrow at the end. */
    @GameTest(structure = ARENA, maxTicks = 180)
    public void crossbowArcherChargesThenShootsOneArrow(GameTestHelper helper) {
        Use use = watchFirstUse(helper, "crossbow_archer");
        helper.succeedWhen(() -> {
            helper.assertTrue(use.ended >= 0, "the crossbow was never charged and put down (started " + use.started + ")");
            helper.assertTrue(use.ticksUsing >= 23 && use.ticksUsing <= 26, "the crossbow was charged " + use.ticksUsing + " ticks");
            helper.assertValueEqual(use.arrowsWhileUsing, 0, "arrows before the end of the charge");
            helper.assertValueEqual(use.arrowsAtEnd, 1, "arrows when the charge ended");
        });
    }

    /**
     * "!captain" in chat makes the nearest camp archer the captain ({@code setVariant}): the script says so to the
     * player, the archer saves {@code Variant: "captain"} and stands a quarter taller (1.6 to 2.0 blocks).
     */
    @GameTest(structure = ARENA, maxTicks = 60)
    public void chatCallsTheCaptain(GameTestHelper helper) {
        Mob archer = type(helper, "camp_archer").spawn(helper.getLevel(), helper.absolutePos(WEST), EntitySpawnReason.SPAWN_ITEM_USE);
        helper.assertTrue(archer != null, "no camp archer spawned");
        archer.setNoAi(true);
        ParityEars ears = new ParityEars(helper, WEST.east(4), GameType.CREATIVE, "msm-captain");
        ears.chat("!captain");
        List<String> lines = systemLines(ears.packets());
        ears.close();
        helper.assertTrue(lines.stream().anyMatch(l -> CAPTAIN.matcher(l).matches()), "no captain line; said " + lines);
        helper.succeedWhen(() -> {
            helper.assertValueEqual(command(helper, WEST, "execute if entity @e[type=" + NAMESPACE
                    + ":camp_archer,distance=..2,nbt={Variant:\"captain\"}]"), 1, "camp archers saved as the captain");
            helper.assertTrue(Math.abs(archer.getBbHeight() - 2.0f) < 0.01f, "the captain stands " + archer.getBbHeight());
        });
    }

    // Fluid, portal, throwable (ADR 0142 D8 to D10)

    /** The bog water is a fluid with its liquid block and bucket. */
    @GameTest
    public void bogWaterHasItsBlockAndBucket(GameTestHelper helper) {
        helper.assertTrue(BuiltInRegistries.FLUID.containsKey(id("bog_water")), "fluid " + id("bog_water"));
        Fluid fluid = BuiltInRegistries.FLUID.getValue(id("bog_water"));
        Block liquid = block(helper, "bog_water");
        helper.assertTrue(liquid.defaultBlockState().getFluidState().getType() == fluid, "the liquid block holds "
                + liquid.defaultBlockState().getFluidState());
        Item bucket = item(helper, "bog_water_bucket");
        helper.assertTrue(bucket instanceof BucketItem b && b.getContent() == fluid, "the bucket does not hold the fluid");
        helper.succeed();
    }

    /** The sea portal is a vanilla {@link Portal} whose client transition is none (its own overlay and sound instead). */
    @GameTest
    public void seaPortalHasNoVanillaTransition(GameTestHelper helper) {
        Block portal = block(helper, "sea_portal");
        helper.assertTrue(portal instanceof Portal, "the sea portal is not a vanilla Portal: " + portal.getClass());
        helper.assertValueEqual(((Portal) portal).getLocalTransition(), Portal.Transition.NONE, "the sea portal's transition");
        helper.assertFalse(BuiltInRegistries.ITEM.containsKey(id("sea_portal")), "the sea portal has an item");
        helper.succeed();
    }

    /** The smoke bomb throws one item at speed 1.5 and gravity 0.03 and takes it from the hand. */
    @GameTest
    public void smokeBombThrows(GameTestHelper helper) {
        Item bomb = item(helper, "smoke_bomb");
        Player player = helper.makeMockPlayer(GameType.SURVIVAL);
        player.snapTo(helper.absoluteVec(Vec3.atBottomCenterOf(AT)));
        ItemStack stack = new ItemStack(bomb, 4);
        player.setItemInHand(InteractionHand.MAIN_HAND, stack);
        InteractionResult result = stack.use(helper.getLevel(), player, InteractionHand.MAIN_HAND);
        helper.assertTrue(result.consumesAction(), "use did not throw: " + result);
        helper.assertValueEqual(player.getMainHandItem().getCount(), 3, "a throw takes one bomb from the hand");
        List<ThrowableItemProjectile> thrown = helper.getLevel().getEntitiesOfClass(ThrowableItemProjectile.class,
                new AABB(player.blockPosition()).inflate(8), e -> e.getItem().is(bomb));
        helper.assertValueEqual(thrown.size(), 1, "thrown bombs");
        double speed = thrown.getFirst().getDeltaMovement().length();
        helper.assertTrue(Math.abs(speed - 1.5) < 0.25, "smoke bomb speed 1.5, got " + speed);
        helper.assertTrue(Math.abs(thrown.getFirst().getGravity() - 0.03) < 1e-6, "smoke bomb gravity " + thrown.getFirst().getGravity());
        thrown.forEach(Entity::discard);
        helper.succeed();
    }
}
