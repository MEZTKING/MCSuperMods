package dev.mcsupermods.runtime.client;

import dev.mcsupermods.runtime.loader.BlockType;
import dev.mcsupermods.runtime.platform.ClientEvents;
import java.util.List;
import net.minecraft.client.color.block.BlockTintSource;
import net.minecraft.client.color.block.BlockTintSources;
import net.minecraft.world.level.block.Block;

/**
 * A block's tint on its model's tint index 0, NeoForge (ADR 0068 D6, ADR 0148 D6; ADR 0159 D3; B1408): tinted leaves take
 * vanilla's foliage, grass or dry foliage colour of the biome, or a constant colour; a project cauldron's content its
 * fluid's colour. A list of vanilla's {@code BlockTintSource}s (one, for index 0) through NeoForge's block tint event.
 */
public final class BlockTints {
    private BlockTints() {}

    /** Tints {@code block} with {@code tint}; a constant colour gets full alpha, as vanilla's spruce leaves. */
    public static void register(Block block, BlockType.Tint tint) {
        List<BlockTintSource> sources = List.of(source(tint));
        ClientEvents.blockTint(sources, block);
    }

    /** Tints {@code block} with the RGB colour {@code rgb}, with full alpha. */
    public static void constant(Block block, int rgb) {
        List<BlockTintSource> sources = List.of(BlockTintSources.constant(0xFF000000 | (rgb & 0xFFFFFF)));
        ClientEvents.blockTint(sources, block);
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
