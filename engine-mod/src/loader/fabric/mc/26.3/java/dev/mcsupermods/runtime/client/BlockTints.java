package dev.mcsupermods.runtime.client;

import dev.mcsupermods.runtime.loader.BlockType;
import java.util.List;
import net.fabricmc.fabric.api.client.rendering.v1.BlockColorRegistry;
import net.minecraft.client.color.block.BlockTintSource;
import net.minecraft.client.color.block.BlockTintSources;
import net.minecraft.world.level.block.Block;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): a block's tint, by Fabric API, on its model's tint index 0. Tinted leaves
 * (ADR 0068 D6) take vanilla's foliage, grass or dry foliage colour of the biome, or a constant colour; a project
 * cauldron's content (ADR 0148 D6) its fluid's colour. 26.x: Fabric's {@code BlockColorRegistry} with a list of
 * vanilla's {@code BlockTintSource}s (one, for index 0).
 */
public final class BlockTints {
    private BlockTints() {}

    /** Tints {@code block} with {@code tint}; a constant colour gets full alpha, as vanilla's spruce leaves. */
    public static void register(Block block, BlockType.Tint tint) {
        BlockColorRegistry.register(List.of(source(tint)), block);
    }

    /** Tints {@code block} with the RGB colour {@code rgb}, with full alpha. */
    public static void constant(Block block, int rgb) {
        BlockColorRegistry.register(List.of(BlockTintSources.constant(0xFF000000 | (rgb & 0xFFFFFF))), block);
    }

    /** The vanilla tint source of a tint. */
    private static BlockTintSource source(BlockType.Tint tint) {
        return switch (tint) {
            case BlockType.SourceTint s -> switch (s.source()) {
                case FOLIAGE -> BlockTintSources.foliage();
                case GRASS -> BlockTintSources.grass();
                case DRY_FOLIAGE -> BlockTintSources.dryFoliage();
            };
            case BlockType.ColourTint c -> BlockTintSources.constant(0xFF000000 | c.rgb());
        };
    }
}
