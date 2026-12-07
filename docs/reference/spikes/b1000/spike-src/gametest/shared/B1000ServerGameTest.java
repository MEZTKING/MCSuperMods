package dev.mcsupermods.runtime.gametest.b1000;

import io.netty.buffer.Unpooled;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import net.fabricmc.fabric.api.event.registry.RegistryAttribute;
import net.fabricmc.fabric.api.event.registry.RegistryAttributeHolder;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.core.BlockPos;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.network.FriendlyByteBuf;
import net.minecraft.network.protocol.Packet;
import net.minecraft.network.protocol.game.ClientboundBlockEntityDataPacket;
import net.minecraft.network.protocol.game.ClientboundContainerSetDataPacket;
import net.minecraft.resources.Identifier;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.SimpleContainer;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.EntityTypes;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.AgeableMob;
import net.minecraft.world.entity.ai.attributes.AttributeInstance;
import net.minecraft.world.entity.ai.attributes.AttributeModifier;
import net.minecraft.world.entity.ai.attributes.Attributes;
import net.minecraft.world.entity.player.Inventory;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.entity.projectile.arrow.AbstractArrow;
import net.minecraft.world.inventory.AbstractContainerMenu;
import net.minecraft.world.inventory.BrewingStandMenu;
import net.minecraft.world.inventory.ChestMenu;
import net.minecraft.world.inventory.CraftingMenu;
import net.minecraft.world.inventory.FurnaceMenu;
import net.minecraft.world.inventory.HopperMenu;
import net.minecraft.world.inventory.RecipeBookMenu;
import net.minecraft.world.inventory.SimpleContainerData;
import net.minecraft.world.inventory.Slot;
import net.minecraft.world.item.CrossbowItem;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.ChunkPos;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.Vec3;

/**
 * B1000 spike server GameTests (CS1, CS3, CS5, CS6, CS8, CS14, CS17, CS22), run by {@code ./gradlew runGameTest
 * [-Pmc=26.4]} on a scratch copy of engine-mod. They observe and record; each writes JSON lines through
 * {@link B1000Spike#record} and succeeds unless the set-up itself fails.
 */
public class B1000ServerGameTest {
    private static final String ARENA = "msm_runtime_gametest:arena";

    private static String stack(ItemStack s) {
        return s.isEmpty() ? "empty" : BuiltInRegistries.ITEM.getKey(s.getItem()).getPath() + "x" + s.getCount();
    }

    /** Where in {@code menu} the item now is (slot indices). */
    private static List<Integer> where(AbstractContainerMenu menu, net.minecraft.world.item.Item item) {
        List<Integer> out = new ArrayList<>();
        for (int i = 0; i < menu.slots.size(); i++) {
            if (menu.slots.get(i).getItem().is(item)) {
                out.add(i);
            }
        }
        return out;
    }

    /** CS5: vanilla's furnace shift-click order, observed: where each kind of stack goes from each place. */
    @GameTest
    public void cs5FurnaceQuickMove(GameTestHelper helper) {
        Player player = helper.makeMockPlayer(GameType.SURVIVAL);
        StringBuilder out = new StringBuilder();
        record Case(String name, ItemStack stack, int from) {}
        List<Case> cases = List.of(
                new Case("raw_iron from main", new ItemStack(Items.RAW_IRON, 5), 3),
                new Case("coal from main", new ItemStack(Items.COAL, 5), 3),
                new Case("oak_log (smeltable and fuel) from main", new ItemStack(Items.OAK_LOG, 5), 3),
                new Case("dirt (neither) from main", new ItemStack(Items.DIRT, 5), 3),
                new Case("dirt (neither) from hotbar", new ItemStack(Items.DIRT, 5), 30),
                new Case("raw_iron from hotbar", new ItemStack(Items.RAW_IRON, 5), 30),
                new Case("iron_ingot from result", new ItemStack(Items.IRON_INGOT, 5), 2),
                new Case("raw_iron from input", new ItemStack(Items.RAW_IRON, 5), 0),
                new Case("coal from fuel", new ItemStack(Items.COAL, 5), 1));
        for (Case c : cases) {
            player.getInventory().clearContent();
            FurnaceMenu menu = new FurnaceMenu(1, player.getInventory(), new SimpleContainer(3), new SimpleContainerData(4));
            menu.slots.get(c.from()).set(c.stack().copy());
            ItemStack back = menu.quickMoveStack(player, c.from());
            if (out.length() > 0) {
                out.append(',');
            }
            out.append("{\"case\":").append(B1000Spike.q(c.name())).append(",\"from\":").append(c.from())
                    .append(",\"to\":").append(B1000Spike.q(where(menu, c.stack().getItem()))).append(",\"returned\":")
                    .append(B1000Spike.q(stack(back))).append('}');
        }
        FurnaceMenu furnace = new FurnaceMenu(1, player.getInventory());
        B1000Menu ours = B1000Menu.client(2, player.getInventory(), new B1000Spike.Opening("b1000:screen", 4));
        B1000Spike.record("cs5", "\"furnaceIsRecipeBookMenu\":" + (furnace instanceof RecipeBookMenu) + ",\"oursIsRecipeBookMenu\":"
                + (((Object) ours) instanceof RecipeBookMenu) + ",\"furnaceSlots\":" + furnace.slots.size() + ",\"cases\":[" + out + "]");
        helper.succeed();
    }

    /** CS3: each vanilla menu's slot sections (26.4; "-" on 26.3, which has none). */
    @GameTest
    public void cs3VanillaSlotSections(GameTestHelper helper) {
        Player player = helper.makeMockPlayer(GameType.SURVIVAL);
        Inventory inv = player.getInventory();
        Map<String, AbstractContainerMenu> menus = new LinkedHashMap<>();
        menus.put("furnace", new FurnaceMenu(1, inv));
        menus.put("chest_3_rows", ChestMenu.threeRows(2, inv));
        menus.put("hopper", new HopperMenu(3, inv));
        menus.put("brewing_stand", new BrewingStandMenu(4, inv));
        menus.put("crafting_table", new CraftingMenu(5, inv));
        menus.put("b1000", B1000Menu.client(6, inv, new B1000Spike.Opening("b1000:screen", 6)));
        StringBuilder out = new StringBuilder();
        for (var e : menus.entrySet()) {
            if (out.length() > 0) {
                out.append(',');
            }
            out.append(B1000Spike.q(e.getKey())).append(':').append(B1000Spike.q(runs(B1000Seams.sections(e.getValue()))));
        }
        B1000Spike.record("cs3", "\"sections\":{" + out + "}");
        helper.succeed();
    }

    /** Run-length text of a list: "INPUT x1, FUEL x1, ...". */
    private static String runs(List<String> list) {
        StringBuilder sb = new StringBuilder();
        String last = null;
        int n = 0;
        for (String s : list) {
            if (s.equals(last)) {
                n++;
            } else {
                if (last != null) {
                    sb.append(last).append(" x").append(n).append(", ");
                }
                last = s;
                n = 1;
            }
        }
        if (last != null) {
            sb.append(last).append(" x").append(n);
        }
        return sb.toString();
    }

    /** CS1, CS6: open the extended menu on a joined player; the packets sent, and data values above four and 16 bits. */
    @GameTest(structure = ARENA)
    public void cs1cs6OpenAndData(GameTestHelper helper) {
        int[] values = {70000, -5, 32767, 32768, 65535, 65536, 123456789, 1};
        try (B1000Players.Recorded rec = B1000Players.join(helper, "b1000a", new Vec3(2, 1, 2), GameType.SURVIVAL)) {
            SimpleContainerData data = new SimpleContainerData(B1000Menu.DATA);
            for (int i = 0; i < values.length; i++) {
                data.set(i, values[i]);
            }
            var opened = rec.player().openMenu(new B1000MenuProvider(new B1000Spike.Opening("b1000:screen", 6), new SimpleContainer(6), data));
            List<Packet<?>> sent = rec.connection().take();
            List<String> kinds = sent.stream().map(p -> p.type().id().toString()).distinct().collect(Collectors.toList());
            StringBuilder wire = new StringBuilder();
            for (Packet<?> p : sent) {
                if (p instanceof ClientboundContainerSetDataPacket d) {
                    FriendlyByteBuf buf = new FriendlyByteBuf(Unpooled.buffer());
                    ClientboundContainerSetDataPacket.STREAM_CODEC.encode(buf, d);
                    int bytes = buf.readableBytes();
                    ClientboundContainerSetDataPacket back = ClientboundContainerSetDataPacket.STREAM_CODEC.decode(buf);
                    if (wire.length() > 0) {
                        wire.append(',');
                    }
                    wire.append("{\"id\":").append(d.getId()).append(",\"sent\":").append(d.getValue()).append(",\"afterWire\":")
                            .append(back.getValue()).append(",\"bytes\":").append(bytes).append('}');
                }
            }
            // A data id above 255 and a value above 16 bits, straight through the codec.
            FriendlyByteBuf buf = new FriendlyByteBuf(Unpooled.buffer());
            ClientboundContainerSetDataPacket.STREAM_CODEC.encode(buf, new ClientboundContainerSetDataPacket(1, 300, 70000));
            ClientboundContainerSetDataPacket big = ClientboundContainerSetDataPacket.STREAM_CODEC.decode(buf);
            boolean synced = RegistryAttributeHolder.get(BuiltInRegistries.MENU).hasAttribute(RegistryAttribute.SYNCED);
            B1000Spike.record("cs1cs6", "\"opened\":" + B1000Spike.q(opened) + ",\"menuClass\":"
                    + B1000Spike.q(rec.player().containerMenu.getClass().getName()) + ",\"packets\":" + B1000Spike.q(kinds)
                    + ",\"menuRegistrySynced\":" + synced + ",\"menuTypeId\":" + B1000Spike.q(BuiltInRegistries.MENU.getKey(B1000Spike.MENU))
                    + ",\"menuTypeRawId\":" + BuiltInRegistries.MENU.getId(B1000Spike.MENU)
                    + ",\"data\":[" + wire + "],\"id300value70000\":{\"id\":" + big.getId() + ",\"value\":" + big.getValue() + "}");
            // A later change: only the changed value is sent.
            data.set(0, 5);
            rec.player().containerMenu.broadcastChanges();
            List<String> later = rec.connection().take().stream().filter(p -> p instanceof ClientboundContainerSetDataPacket)
                    .map(p -> ((ClientboundContainerSetDataPacket) p).getId() + "=" + ((ClientboundContainerSetDataPacket) p).getValue())
                    .collect(Collectors.toList());
            B1000Spike.record("cs6-change", "\"afterChangingValue0\":" + B1000Spike.q(later));
        }
        helper.succeed();
    }

    /** Joins a recording player at {@code rel} and gets every chunk it should see sent and acknowledged. */
    private static B1000Players.Recorded tracking(GameTestHelper helper, String name, Vec3 rel) {
        B1000Players.Recorded rec = B1000Players.join(helper, name, rel, GameType.SURVIVAL);
        ServerPlayer p = rec.player();
        ServerLevel level = helper.getLevel();
        level.getChunkSource().move(p);
        for (int i = 0; i < 200 && p.connection.chunkSender.isPending(ChunkPos.containing(p.blockPosition()).pack()); i++) {
            p.connection.chunkSender.sendNextChunks(p);
            p.connection.chunkSender.onChunkBatchReceivedByClient(64f);
        }
        for (int i = 0; i < 50; i++) {
            p.connection.chunkSender.sendNextChunks(p);
            p.connection.chunkSender.onChunkBatchReceivedByClient(64f);
        }
        return rec;
    }

    /** CS8: setChanged plus sendBlockUpdated sends the update packet to every player tracking the chunk, without the secret. */
    @GameTest(structure = ARENA, maxTicks = 100)
    public void cs8UpdatePacket(GameTestHelper helper) {
        BlockPos rel = new BlockPos(3, 1, 3);
        helper.setBlock(rel, B1000Spike.DISPLAY);
        BlockPos abs = helper.absolutePos(rel);
        B1000Players.Recorded a = tracking(helper, "b1000b", new Vec3(2, 1, 2));
        B1000Players.Recorded b = tracking(helper, "b1000c", new Vec3(5, 1, 5));
        ChunkPos chunk = ChunkPos.containing(abs);
        var map = helper.getLevel().getChunkSource().chunkMap;
        boolean aTracks = map.isChunkTracked(a.player(), chunk.x(), chunk.z());
        boolean bTracks = map.isChunkTracked(b.player(), chunk.x(), chunk.z());
        int playersForChunk = map.getPlayers(chunk, false).size();
        B1000DisplayBlockEntity be = helper.getBlockEntity(rel, B1000DisplayBlockEntity.class);
        int tagsAtChunkSend = be.updateTags;
        a.connection().take();
        b.connection().take();
        be.show(new ItemStack(Items.DIAMOND_SWORD));
        helper.runAfterDelay(3, () -> {
            List<String> got = new ArrayList<>();
            for (B1000Players.Recorded r : List.of(a, b)) {
                for (Packet<?> p : r.connection().take()) {
                    if (p instanceof ClientboundBlockEntityDataPacket d && d.getPos().equals(abs)) {
                        got.add(r.player().getName().getString() + ":" + d.getTag());
                    }
                }
            }
            B1000Spike.record("cs8", "\"aTracksChunk\":" + aTracks + ",\"bTracksChunk\":" + bTracks + ",\"playersForChunk\":"
                    + playersForChunk + ",\"updateTagsAtChunkSend\":" + tagsAtChunkSend + ",\"updateTagsAfterShow\":" + be.updateTags
                    + ",\"blockEntityPackets\":" + B1000Spike.q(got) + ",\"secretSent\":" + got.stream().anyMatch(s -> s.contains("secret"))
                    + ",\"dedicatedServer\":" + (FabricLoader.getInstance().getEnvironmentType() == net.fabricmc.api.EnvType.SERVER));
            a.close();
            b.close();
            helper.succeed();
        });
    }

    @SuppressWarnings("unchecked")
    private static <T extends Entity> EntityType<T> type(String ns, String path) {
        return (EntityType<T>) BuiltInRegistries.ENTITY_TYPE.getValue(Identifier.fromNamespaceAndPath(ns, path));
    }

    private static String use(LivingEntity e) {
        return "{\"using\":" + e.isUsingItem() + ",\"ticksUsing\":" + e.getTicksUsingItem() + ",\"remaining\":" + e.getUseItemRemainingTicks()
                + ",\"useItem\":" + B1000Spike.q(stack(e.getUseItem())) + "}";
    }

    /** CS14: a zombie and the runtime's rg_archer drawing a bow and charging a crossbow through startUsingItem. */
    @GameTest(structure = ARENA, maxTicks = 120)
    public void cs14UsingItems(GameTestHelper helper) {
        Mob zombieBow = helper.spawnWithNoFreeWill(EntityTypes.ZOMBIE, new BlockPos(1, 1, 1));
        Mob archerBow = helper.spawnWithNoFreeWill(type("msm_test", "rg_archer"), new BlockPos(1, 1, 7));
        Mob zombieXbow = helper.spawnWithNoFreeWill(EntityTypes.ZOMBIE, new BlockPos(7, 1, 1));
        Mob zombieXbowArrows = helper.spawnWithNoFreeWill(EntityTypes.ZOMBIE, new BlockPos(7, 1, 7));
        for (Mob m : List.of(zombieBow, archerBow)) {
            m.setItemInHand(InteractionHand.MAIN_HAND, new ItemStack(Items.BOW));
        }
        zombieXbow.setItemInHand(InteractionHand.MAIN_HAND, new ItemStack(Items.CROSSBOW));
        zombieXbowArrows.setItemInHand(InteractionHand.MAIN_HAND, new ItemStack(Items.CROSSBOW));
        zombieXbowArrows.setItemInHand(InteractionHand.OFF_HAND, new ItemStack(Items.ARROW, 16));
        Map<String, Mob> mobs = new LinkedHashMap<>();
        mobs.put("zombie_bow", zombieBow);
        mobs.put("rg_archer_bow", archerBow);
        mobs.put("zombie_crossbow", zombieXbow);
        mobs.put("zombie_crossbow_arrows_offhand", zombieXbowArrows);
        StringBuilder start = new StringBuilder();
        for (var e : mobs.entrySet()) {
            e.getValue().startUsingItem(InteractionHand.MAIN_HAND);
            start.append(start.length() > 0 ? "," : "").append(B1000Spike.q(e.getKey())).append(':').append(use(e.getValue()));
        }
        helper.runAfterDelay(30, () -> {
            StringBuilder mid = new StringBuilder();
            for (var e : mobs.entrySet()) {
                mid.append(mid.length() > 0 ? "," : "").append(B1000Spike.q(e.getKey())).append(':').append(use(e.getValue()));
            }
            String charged = "{\"zombie_crossbow\":" + CrossbowItem.isCharged(zombieXbow.getMainHandItem()) + ",\"zombie_crossbow_arrows_offhand\":"
                    + CrossbowItem.isCharged(zombieXbowArrows.getMainHandItem()) + "}";
            for (Mob m : mobs.values()) {
                m.releaseUsingItem();
            }
            helper.runAfterDelay(5, () -> {
                AABB box = new AABB(helper.absolutePos(BlockPos.ZERO)).inflate(16);
                int arrowsBow = helper.getLevel().getEntitiesOfClass(AbstractArrow.class, box, a -> a.getOwner() == zombieBow || a.getOwner() == archerBow).size();
                B1000Spike.record("cs14", "\"afterStart\":{" + start + "},\"after30Ticks\":{" + mid + "},\"crossbowCharged\":" + charged
                        + ",\"arrowsFromBowRelease\":" + arrowsBow + ",\"zombieBowAfterRelease\":" + use(zombieBow)
                        + ",\"bowUseDuration\":" + new ItemStack(Items.BOW).getUseDuration(zombieBow)
                        + ",\"crossbowChargeTicks\":" + CrossbowItem.getChargeDuration(new ItemStack(Items.CROSSBOW), zombieXbow));
                helper.succeed();
            });
        });
    }

    private static String size(Entity e) {
        String s = String.format(java.util.Locale.ROOT, "{\"w\":%.4f,\"h\":%.4f,\"eye\":%.4f", e.getBbWidth(), e.getBbHeight(), e.getEyeHeight());
        if (e instanceof LivingEntity l) {
            s += String.format(java.util.Locale.ROOT, ",\"scale\":%.4f,\"ageScale\":%.4f,\"baby\":%s", l.getScale(), l.getAgeScale(), l.isBaby());
        }
        return s + "}";
    }

    private static AttributeModifier scaleBy(double amount, String path) {
        return new AttributeModifier(Identifier.fromNamespaceAndPath("b1000", path), amount, AttributeModifier.Operation.ADD_VALUE);
    }

    /** CS17: minecraft:scale as a permanent modifier: hitbox, eye height, babies, riders and what is saved. */
    @GameTest(structure = ARENA, maxTicks = 40)
    public void cs17Scale(GameTestHelper helper) {
        Mob zombie = helper.spawnWithNoFreeWill(EntityTypes.ZOMBIE, new BlockPos(1, 1, 1));
        Mob baby = helper.spawnWithNoFreeWill(EntityTypes.ZOMBIE, new BlockPos(3, 1, 1));
        Mob farm = helper.spawnWithNoFreeWill(type("msm_test", "tb_farm"), new BlockPos(5, 1, 1));
        Mob pig = helper.spawnWithNoFreeWill(EntityTypes.PIG, new BlockPos(7, 1, 7));
        Mob rider = helper.spawnWithNoFreeWill(EntityTypes.ZOMBIE, new BlockPos(7, 1, 7));
        baby.setBaby(true);
        if (farm instanceof AgeableMob ageable) {
            ageable.setAge(-24000);
        }
        boolean riding = rider.startRiding(pig, true, false);
        Map<String, String> before = new LinkedHashMap<>();
        before.put("zombie", size(zombie));
        before.put("baby_zombie", size(baby));
        before.put("tb_farm_baby", size(farm));
        before.put("pig", size(pig));
        helper.runAfterDelay(2, () -> {
            double riderOffsetBefore = rider.getY() - pig.getY();
            Vec3 ridePosBefore = pig.getPassengerRidingPosition(rider).subtract(pig.position());
            for (Mob m : List.of(zombie, baby, farm, pig)) {
                AttributeInstance scale = m.getAttribute(Attributes.SCALE);
                scale.addPermanentModifier(scaleBy(1.0, "double"));
            }
            AttributeInstance zs = zombie.getAttribute(Attributes.SCALE);
            zs.addTransientModifier(scaleBy(0.0, "transient"));
            Map<String, String> immediately = new LinkedHashMap<>();
            immediately.put("zombie", size(zombie));
            immediately.put("baby_zombie", size(baby));
            immediately.put("tb_farm_baby", size(farm));
            immediately.put("pig", size(pig));
            helper.runAfterDelay(2, () -> {
                Map<String, String> after = new LinkedHashMap<>();
                after.put("zombie", size(zombie));
                after.put("baby_zombie", size(baby));
                after.put("tb_farm_baby", size(farm));
                after.put("pig", size(pig));
                double riderOffsetAfter = rider.getY() - pig.getY();
                Vec3 ridePosAfter = pig.getPassengerRidingPosition(rider).subtract(pig.position());
                var packed = zs.pack();
                String packedText = packed.toString();
                String saved = zombie.getAttributes().pack().stream().filter(p -> p.attribute().is(Attributes.SCALE)).map(Object::toString)
                        .collect(Collectors.joining(";"));
                B1000Spike.record("cs17", "\"before\":" + json(before) + ",\"sameTick\":" + json(immediately) + ",\"after2Ticks\":" + json(after)
                        + ",\"riding\":" + riding + ",\"riderOffsetBefore\":" + riderOffsetBefore + ",\"riderOffsetAfter\":" + riderOffsetAfter
                        + ",\"ridePosBefore\":" + B1000Spike.q(ridePosBefore) + ",\"ridePosAfter\":" + B1000Spike.q(ridePosAfter)
                        + ",\"zombieScaleModifiers\":" + zs.getModifiers().size() + ",\"packedInstance\":" + B1000Spike.q(packedText)
                        + ",\"savedScale\":" + B1000Spike.q(saved));
                helper.succeed();
            });
        });
    }

    private static String json(Map<String, String> map) {
        return "{" + map.entrySet().stream().map(e -> B1000Spike.q(e.getKey()) + ":" + e.getValue()).collect(Collectors.joining(",")) + "}";
    }

    /** CS22: the Mixin configs Mixin loaded in this (dedicated server) run; the client-only one must be absent. */
    @GameTest
    public void cs22MixinConfigsOnServer(GameTestHelper helper) {
        String configs = B1000Spike.mixinConfigNames();
        B1000Spike.record("cs22-server", "\"env\":" + B1000Spike.q(FabricLoader.getInstance().getEnvironmentType()) + ",\"mixinConfigs\":"
                + B1000Spike.q(configs) + ",\"fogMixinCalls\":" + B1000Spike.fogMixinCalls);
        helper.succeed();
    }

    @SuppressWarnings("unused")
    private static Slot unused;
}
