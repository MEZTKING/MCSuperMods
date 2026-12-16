package dev.mcsupermods.runtime.client;

import dev.mcsupermods.runtime.loader.BlockType;
import dev.mcsupermods.runtime.platform.ClientEvents;
import net.minecraft.client.renderer.BiomeColors;
import net.minecraft.core.BlockPos;
import net.minecraft.world.level.BlockAndTintGetter;
import net.minecraft.world.level.DryFoliageColor;
import net.minecraft.world.level.FoliageColor;
import net.minecraft.world.level.GrassColor;
import net.minecraft.world.level.block.Block;

/**
 * A block's tint on its model's tint index 0, NeoForge (ADR 0068 D6, ADR 0148 D6; ADR 0159 D3; B1408): tinted leaves take
 * vanilla's foliage, grass or dry foliage colour of the biome, or a constant colour; a project cauldron's content its
 * fluid's colour. 1.21.11 (checked with {@code javap}, 2026-12-16; B1417), as the Fabric seam of the same version: a
 * {@code BlockColor} through NeoForge's {@code RegisterColorHandlersEvent.Block} that answers index 0 and leaves the
 * others untinted ({@code -1}); without a level or place (an item's picture) the biome colours are vanilla's defaults.
 */
public final class BlockTints {
    private BlockTints() {}

    /** Tints {@code block} with {@code tint}; a constant colour gets full alpha, as vanilla's spruce leaves. */
    public static void register(Block block, BlockType.Tint tint) {
        ClientEvents.blockColour((state, level, pos, index) -> index == 0 ? colour(tint, level, pos) : -1, block);
    }

    /** Tints {@code block} with the RGB colour {@code rgb}, with full alpha. */
    public static void constant(Block block, int rgb) {
        int argb = 0xFF000000 | (rgb & 0xFFFFFF);
        ClientEvents.blockColour((state, level, pos, index) -> index == 0 ? argb : -1, block);
    }

    /** The colour of {@code tint} at {@code pos} in {@code level}; both may be null. */
    private static int colour(BlockType.Tint tint, BlockAndTintGetter level, BlockPos pos) {
        boolean placed = level != null && pos != null;
        return switch (tint) {
            case BlockType.SourceTint s -> switch (s.source()) {
                case FOLIAGE -> placed ? BiomeColors.getAverageFoliageColor(level, pos) : FoliageColor.FOLIAGE_DEFAULT;
                case GRASS -> placed ? BiomeColors.getAverageGrassColor(level, pos) : GrassColor.getDefaultColor();
                case DRY_FOLIAGE -> placed ? BiomeColors.getAverageDryFoliageColor(level, pos)
                        : DryFoliageColor.FOLIAGE_DRY_DEFAULT;
            };
            case BlockType.ColourTint c -> 0xFF000000 | c.rgb();
        };
    }
}
