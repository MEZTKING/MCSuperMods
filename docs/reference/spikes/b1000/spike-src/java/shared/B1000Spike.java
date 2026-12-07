package dev.mcsupermods.runtime.gametest.b1000;

import io.netty.buffer.ByteBuf;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.Set;
import net.fabricmc.api.ModInitializer;
import net.fabricmc.fabric.api.menu.v1.ExtendedMenuType;
import net.minecraft.core.Registry;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.core.registries.Registries;
import net.minecraft.network.codec.ByteBufCodecs;
import net.minecraft.network.codec.StreamCodec;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.entity.BlockEntityType;
import net.minecraft.world.level.block.state.BlockBehaviour;

/**
 * B1000 spike (throwaway, never part of a real build): a display block with a block entity that sends the update
 * packet, and one extended menu type whose opening data carries a screen id and a slot count (CS1). Loaded by the
 * GameTest source set of a scratch copy of engine-mod only (see the spike README).
 */
public final class B1000Spike implements ModInitializer {
    public static final String NS = "b1000";

    /** The opening data of the spike's menu: a screen id and the block entity's slot count. */
    public record Opening(String screen, int slots) {
        public static final StreamCodec<ByteBuf, Opening> STREAM_CODEC = StreamCodec.composite(
                ByteBufCodecs.STRING_UTF8, Opening::screen, ByteBufCodecs.VAR_INT, Opening::slots, Opening::new);
    }

    /** Calls the client-only fog Mixin counted (CS22); stays 0 where the Mixin is not applied. */
    public static volatile int fogMixinCalls;

    public static Block DISPLAY;
    public static BlockEntityType<B1000DisplayBlockEntity> DISPLAY_BE;
    public static ExtendedMenuType<B1000Menu, Opening> MENU;

    public static Identifier id(String path) {
        return Identifier.fromNamespaceAndPath(NS, path);
    }

    @Override
    public void onInitialize() {
        ResourceKey<Block> key = ResourceKey.create(Registries.BLOCK, id("display"));
        DISPLAY = Registry.register(BuiltInRegistries.BLOCK, key,
                new B1000DisplayBlock(BlockBehaviour.Properties.of().setId(key).noOcclusion().strength(1f)));
        DISPLAY_BE = Registry.register(BuiltInRegistries.BLOCK_ENTITY_TYPE, id("display"),
                new BlockEntityType<>(B1000DisplayBlockEntity::new, Set.of(DISPLAY)));
        MENU = Registry.register(BuiltInRegistries.MENU, id("screen"),
                new ExtendedMenuType<>((syncId, inventory, opening) -> B1000Menu.client(syncId, inventory, opening), Opening.STREAM_CODEC));
        record("init", "\"menuType\":\"" + MENU.getClass().getName() + "\"");
    }

    /** One line of JSON to {@code $B1000_OUT/<name>.jsonl} (or the log when unset). */
    public static synchronized void record(String name, String jsonFields) {
        String line = "{\"mc\":\"" + net.minecraft.SharedConstants.getCurrentVersion().name() + "\"," + jsonFields + "}";
        String dir = System.getenv("B1000_OUT");
        if (dir == null) {
            System.out.println("[B1000] " + name + " " + line);
            return;
        }
        try {
            Path out = Path.of(dir, name + ".jsonl");
            Files.createDirectories(out.getParent());
            Files.writeString(out, line + "\n", StandardCharsets.UTF_8, StandardOpenOption.CREATE, StandardOpenOption.APPEND);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    /**
     * The Mixin configs this run's Mixin processor holds (applied and pending), by reflection on the active
     * transformer; {@code Mixins.getConfigs()} is empty once the configs are taken in, so it cannot tell.
     */
    public static String mixinConfigNames() {
        try {
            Object transformer = org.spongepowered.asm.mixin.MixinEnvironment.getCurrentEnvironment().getActiveTransformer();
            java.lang.reflect.Field pf = transformer.getClass().getDeclaredField("processor");
            pf.setAccessible(true);
            Object processor = pf.get(transformer);
            java.util.List<String> names = new java.util.ArrayList<>();
            for (String field : new String[] {"configs", "pendingConfigs"}) {
                java.lang.reflect.Field f = processor.getClass().getDeclaredField(field);
                f.setAccessible(true);
                for (Object config : (java.util.Collection<?>) f.get(processor)) {
                    names.add(field + ":" + ((org.spongepowered.asm.mixin.extensibility.IMixinConfig) config).getName());
                }
            }
            java.util.Collections.sort(names);
            return String.join(",", names);
        } catch (Throwable e) {
            return "unreadable: " + e;
        }
    }

    public static String q(Object o) {
        return "\"" + String.valueOf(o).replace("\\", "\\\\").replace("\"", "\\\"") + "\"";
    }
}
