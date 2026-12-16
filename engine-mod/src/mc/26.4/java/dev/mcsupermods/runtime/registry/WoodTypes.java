package dev.mcsupermods.runtime.registry;

import dev.mcsupermods.runtime.loader.BlockType;
import net.minecraft.world.level.block.state.properties.WoodType;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): the vanilla {@link WoodType} of an MSM wood type name (signs, hanging signs
 * and fence gates). 26.x: every name has a constant of the same name.
 */
public final class WoodTypes {
    private WoodTypes() {}

    /**
     * Vanilla's wood type for {@code kind}.
     *
     * @throws IllegalArgumentException for a wood type this Minecraft version does not have (none on 26.x)
     */
    public static WoodType of(BlockType.WoodKind kind) {
        return switch (kind) {
            case OAK -> WoodType.OAK;
            case SPRUCE -> WoodType.SPRUCE;
            case BIRCH -> WoodType.BIRCH;
            case ACACIA -> WoodType.ACACIA;
            case CHERRY -> WoodType.CHERRY;
            case JUNGLE -> WoodType.JUNGLE;
            case DARK_OAK -> WoodType.DARK_OAK;
            case PALE_OAK -> WoodType.PALE_OAK;
            case POPLAR -> WoodType.POPLAR;
            case CRIMSON -> WoodType.CRIMSON;
            case WARPED -> WoodType.WARPED;
            case MANGROVE -> WoodType.MANGROVE;
            case BAMBOO -> WoodType.BAMBOO;
        };
    }
}
