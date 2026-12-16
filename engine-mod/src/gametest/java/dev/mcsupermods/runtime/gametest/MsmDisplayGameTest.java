package dev.mcsupermods.runtime.gametest;

import dev.mcsupermods.runtime.MsmRuntime;
import dev.mcsupermods.runtime.registry.display.BlockAnimPayload;
import dev.mcsupermods.runtime.registry.display.BlockDisplays;
import dev.mcsupermods.runtime.registry.display.MsmDisplayBlockEntity;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.fabricmc.fabric.api.networking.v1.PlayerLookup;
import net.minecraft.core.BlockPos;
import net.minecraft.core.SectionPos;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.nbt.CompoundTag;
import net.minecraft.network.protocol.Packet;
import net.minecraft.network.protocol.game.ClientboundBlockEntityDataPacket;
import net.minecraft.resources.Identifier;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.Container;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.phys.Vec3;

/**
 * Block displays, the server half (ADR 0142 D4, B1005) on {@code msm/msm_test/block/display_*.json}:
 *
 * <ul>
 *   <li>a container's and a machine's update tag carry the shown slots and nothing else; a block without a display
 *       sends nothing, as before;</li>
 *   <li>a change to a shown slot reaches every player tracking the chunk, once a tick however often it changes; a change
 *       to a slot not shown, or to a shown stack's count, sends nothing;</li>
 *   <li>a model alone gets a plain block entity of its own; items alone get none (a warning);</li>
 *   <li>{@code BlockDisplays.playAnimation} addresses the players tracking the chunk and nobody else;</li>
 *   <li>the load checks: a slot past the block's slots and items without slots are left out with a warning.</li>
 * </ul>
 *
 * <p>Packets are read from {@link RecordingPlayers}' connections, made to track the test's chunk as a joined player's
 * would (B1000 CS8's set-up).
 */
public class MsmDisplayGameTest {
    private static final BlockPos AT = new BlockPos(2, 1, 2);
    private static final BlockPos BESIDE = new BlockPos(4, 1, 2);

    private static Identifier id(String path) {
        return Identifier.fromNamespaceAndPath("msm_test", path);
    }

    private static Block block(String path) {
        return BuiltInRegistries.BLOCK.getValue(id(path));
    }

    private static ItemStack gem(int count) {
        Item item = BuiltInRegistries.ITEM.getValue(id("display_gem"));
        return new ItemStack(item, count);
    }

    /** The {@code Slot} numbers of a tag's {@code Items} list, in order. */
    private static List<Integer> slots(CompoundTag tag) {
        return tag.getListOrEmpty("Items").compoundStream().map(c -> (int) c.getByteOr("Slot", (byte) -1)).toList();
    }

    /** A recording player at {@code rel} that tracks the chunks around it, every chunk sent and acknowledged (B1000 CS8). */
    private static RecordingPlayers.Recorded tracking(GameTestHelper helper, String name, Vec3 rel) {
        RecordingPlayers.Recorded rec = RecordingPlayers.join(helper, name, rel, GameType.CREATIVE);
        ServerPlayer p = rec.player();
        helper.getLevel().getChunkSource().move(p);
        for (int i = 0; i < 250; i++) {
            p.connection.chunkSender.sendNextChunks(p);
            p.connection.chunkSender.onChunkBatchReceivedByClient(64f);
            if (i > 50 && !p.connection.chunkSender.isPending(TestCalls.chunkKey(p.blockPosition()))) {
                break;
            }
        }
        rec.connection().take();
        return rec;
    }

    private static boolean tracks(GameTestHelper helper, ServerPlayer player, BlockPos rel) {
        BlockPos abs = helper.absolutePos(rel);
        return helper.getLevel().getChunkSource().chunkMap.isChunkTracked(player, SectionPos.blockToSectionCoord(abs.getX()),
                SectionPos.blockToSectionCoord(abs.getZ()));
    }

    /** The tags of the block entity data packets for {@code rel} sent to {@code rec} since the last call. */
    private static List<CompoundTag> dataPackets(GameTestHelper helper, RecordingPlayers.Recorded rec, BlockPos rel) {
        BlockPos abs = helper.absolutePos(rel);
        List<CompoundTag> out = new ArrayList<>();
        for (Packet<?> packet : rec.connection().take()) {
            if (packet instanceof ClientboundBlockEntityDataPacket data && data.getPos().equals(abs)) {
                out.add(data.getTag());
            }
        }
        return out;
    }

    private static void eq(GameTestHelper helper, Object actual, Object expected, String what) {
        helper.assertValueEqual(actual, expected, what);
    }

    /** The shelf shows slots 0 and 2 of its three (its slot 7 is left out); its update tag holds those two only. */
    @GameTest
    public void theUpdateTagCarriesOnlyTheShownSlots(GameTestHelper helper) {
        helper.setBlock(AT, block("display_shelf"));
        BlockEntity be = helper.getBlockEntity(AT, BlockEntity.class);
        Container container = (Container) be;
        container.setItem(0, gem(1));
        container.setItem(1, new ItemStack(Items.DIAMOND));
        container.setItem(2, new ItemStack(Items.STICK, 5));
        CompoundTag tag = be.getUpdateTag(helper.getLevel().registryAccess());
        eq(helper, slots(tag), List.of(0, 2), "the shown slots in the update tag");
        helper.assertFalse(tag.toString().contains("diamond"), "slot 1 was sent: " + tag);
        helper.assertTrue(be.getUpdatePacket() instanceof ClientboundBlockEntityDataPacket, "no update packet");
        eq(helper, Arrays.toString(BlockDisplays.of(block("display_shelf")).orElseThrow().slots()), "[0, 2]", "the shelf's shown slots");

        helper.setBlock(BESIDE, block("container_holder"));
        BlockEntity plain = helper.getBlockEntity(BESIDE, BlockEntity.class);
        ((Container) plain).setItem(0, gem(1));
        eq(helper, plain.getUpdateTag(helper.getLevel().registryAccess()).size(), 0, "a container without a display sends nothing");
        helper.assertTrue(plain.getUpdatePacket() == null, "a container without a display has an update packet");
        helper.succeed();
    }

    /**
     * Two tracking players each get one packet for three changes in one tick, with the shown slot only; a count change and
     * a change to a slot not shown send nothing.
     */
    @GameTest(maxTicks = 60)
    public void aShownSlotReachesEveryTrackingPlayerOnceATick(GameTestHelper helper) {
        helper.setBlock(AT, block("display_pedestal"));
        helper.setBlock(BESIDE, block("display_shelf"));
        RecordingPlayers.Recorded a = tracking(helper, "b1005a", new Vec3(1.5, 1, 1.5));
        RecordingPlayers.Recorded b = tracking(helper, "b1005b", new Vec3(5.5, 1, 5.5));
        helper.assertTrue(tracks(helper, a.player(), AT) && tracks(helper, b.player(), AT), "the players do not track the test's chunk");
        Container pedestal = helper.getBlockEntity(AT, BlockEntity.class) instanceof Container c ? c : null;
        Container shelf = helper.getBlockEntity(BESIDE, BlockEntity.class) instanceof Container c ? c : null;
        helper.assertTrue(pedestal != null && shelf != null, "no containers");
        helper.runAfterDelay(2, () -> {
            dataPackets(helper, a, AT);
            dataPackets(helper, b, AT);
            pedestal.setItem(0, new ItemStack(Items.DIAMOND));
            pedestal.setItem(0, gem(1));
            pedestal.setItem(0, gem(2));
            helper.runAfterDelay(2, () -> {
                for (RecordingPlayers.Recorded r : List.of(a, b)) {
                    List<CompoundTag> got = dataPackets(helper, r, AT);
                    eq(helper, got.size(), 1, r.player().getName().getString() + "'s packets for three changes in a tick");
                    eq(helper, slots(got.getFirst()), List.of(0), "the slot sent");
                    helper.assertTrue(got.getFirst().toString().contains("msm_test:display_gem"), "the gem was not sent: " + got);
                }
                pedestal.getItem(0).grow(3);
                pedestal.setChanged();
                shelf.setItem(1, gem(1));
                helper.runAfterDelay(2, () -> {
                    eq(helper, dataPackets(helper, a, AT).size(), 0, "packets for a count change");
                    eq(helper, dataPackets(helper, a, BESIDE).size(), 0, "packets for a slot not shown");
                    shelf.setItem(2, gem(1));
                    helper.runAfterDelay(2, () -> {
                        List<CompoundTag> got = dataPackets(helper, b, BESIDE);
                        eq(helper, got.size(), 1, "packets for the shelf's shown slot 2");
                        eq(helper, slots(got.getFirst()), List.of(2), "the shelf's slots sent (slot 1 holds a gem, not shown)");
                        shelf.removeItem(2, 1);
                        helper.runAfterDelay(2, () -> {
                            List<CompoundTag> emptied = dataPackets(helper, b, BESIDE);
                            eq(helper, emptied.size(), 1, "packets for emptying a shown slot");
                            eq(helper, slots(emptied.getFirst()), List.of(), "an emptied slot is sent as missing");
                            a.close();
                            b.close();
                            helper.succeed();
                        });
                    });
                });
            });
        });
    }

    /** A machine's update tag holds its shown input slot only; a hopper-like change reaches a tracking player. */
    @GameTest(maxTicks = 40)
    public void aMachineSendsItsShownSlot(GameTestHelper helper) {
        helper.setBlock(AT, block("display_machine"));
        BlockEntity be = helper.getBlockEntity(AT, BlockEntity.class);
        Container machine = (Container) be;
        RecordingPlayers.Recorded a = tracking(helper, "b1005m", new Vec3(1.5, 1, 1.5));
        machine.setItem(2, new ItemStack(Items.DIAMOND));
        machine.setItem(0, gem(1));
        eq(helper, slots(be.getUpdateTag(helper.getLevel().registryAccess())), List.of(0), "the machine's shown slots");
        helper.runAfterDelay(3, () -> {
            List<CompoundTag> got = dataPackets(helper, a, AT);
            eq(helper, got.size(), 1, "packets for the machine's input");
            eq(helper, slots(got.getFirst()), List.of(0), "the machine's slots sent");
            a.close();
            helper.succeed();
        });
    }

    /** A model alone has a plain block entity with the block's id and no update packet; items alone have none. */
    @GameTest
    public void aModelAloneHasItsOwnBlockEntity(GameTestHelper helper) {
        helper.setBlock(AT, block("display_fan"));
        BlockEntity be = helper.getBlockEntity(AT, BlockEntity.class);
        helper.assertTrue(be instanceof MsmDisplayBlockEntity, "the fan's block entity is " + be);
        eq(helper, BuiltInRegistries.BLOCK_ENTITY_TYPE.getKey(be.getType()), id("display_fan"), "the fan's block entity type");
        helper.assertTrue(be.getUpdatePacket() == null, "a display alone has an update packet");
        helper.setBlock(BESIDE, block("display_items_alone"));
        helper.assertTrue(helper.getLevel().getBlockEntity(helper.absolutePos(BESIDE)) == null, "items alone have a block entity");
        helper.assertTrue(BlockDisplays.of(block("display_items_alone")).isEmpty(), "items alone are a display");
        helper.succeed();
    }

    /** {@code playAnimation} addresses the tracking players and not a player that tracks no chunk; refused without a model. */
    @GameTest(maxTicks = 40)
    public void playAnimationAddressesTheTrackingPlayers(GameTestHelper helper) {
        helper.setBlock(AT, block("display_fan"));
        helper.setBlock(BESIDE, block("display_pedestal"));
        RecordingPlayers.Recorded near = tracking(helper, "b1005near", new Vec3(1.5, 1, 1.5));
        // Joined but sent no chunk yet: it does not track the test's chunk (as a player far away).
        RecordingPlayers.Recorded far = RecordingPlayers.join(helper, "b1005far", new Vec3(1.5, 1, 1.5), GameType.CREATIVE);
        helper.assertFalse(tracks(helper, far.player(), AT), "the untracking player tracks the test's chunk");
        ServerLevel level = helper.getLevel();
        BlockPos abs = helper.absolutePos(AT);
        List<ServerPlayer> addressed = new ArrayList<>();
        List<BlockAnimPayload> payloads = new ArrayList<>();
        BlockDisplays.observe((player, payload) -> {
            if (payload.pos().equals(abs)) {
                addressed.add(player);
                payloads.add(payload);
            }
        });
        try {
            helper.assertTrue(BlockDisplays.playAnimation(level, abs, "wave"), "playAnimation refused the fan");
            helper.assertTrue(addressed.contains(near.player()), "the near player was not addressed");
            helper.assertFalse(addressed.contains(far.player()), "the untracking player was addressed");
            eq(helper, addressed.size(), PlayerLookup.tracking(level, abs).size(), "players addressed");
            eq(helper, payloads.getFirst().animation(), "wave", "the animation sent");
            helper.assertFalse(BlockDisplays.playAnimation(level, helper.absolutePos(BESIDE), "wave"), "a display without a model played");
            helper.assertFalse(BlockDisplays.playAnimation(level, abs, ""), "an empty name played");
            helper.assertFalse(BlockDisplays.playAnimation(level, abs, "x".repeat(BlockAnimPayload.MAX_NAME + 1)), "a long name played");
        } finally {
            BlockDisplays.observe(null);
            near.close();
            far.close();
        }
        helper.succeed();
    }

    /** The load checks: the shelf's slot 7 and items alone are warned about; the displays are registered. */
    @GameTest
    public void theLoadChecksWarn(GameTestHelper helper) {
        List<String> warnings = MsmRuntime.report().warnings();
        helper.assertTrue(warnings.stream().anyMatch(w -> w.contains("display_shelf") && w.contains("item slot 7 is past the block's 3 slot(s)")),
                "no warning for the shelf's slot 7: " + warnings);
        helper.assertTrue(warnings.stream().anyMatch(w -> w.contains("display_items_alone") && w.contains("items need msm:container or msm:machine")),
                "no warning for items alone");
        List<Identifier> ids = BlockDisplays.entries().stream().map(BlockDisplays.Entry::blockId).toList();
        for (String path : List.of("display_pedestal", "display_shelf", "display_spinner", "display_lid", "display_fan", "display_machine")) {
            helper.assertTrue(ids.contains(id(path)), path + " is not a display: " + ids);
        }
        helper.assertFalse(ids.contains(id("display_items_alone")), "items alone are a display");
        helper.succeed();
    }
}
