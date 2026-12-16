package dev.mcsupermods.runtime.registry.types;

import net.fabricmc.fabric.api.object.builder.v1.block.type.WoodTypeBuilder;
import net.minecraft.resources.Identifier;
import net.minecraft.world.level.block.state.properties.WoodType;

/**
 * Version seam (ADR 0038 D2, ADR 0094 D6 and D12, ADR 0158 D8): a project sign's own wood type, named {@code id}, with the
 * sounds and block set type of {@code base}. 1.21.11 (checked by decompiling, 2026-12-16): the sign's board is drawn by
 * the block entity renderer, whose {@code SignRenderer} and {@code HangingSignRenderer} hold a model only for the wood
 * types in {@code WoodType.values()} and fail on any other (B1395b), so the type is registered with Fabric's builder,
 * whose client Mixins give it the model layers and the board picture {@code <ns>:entity/signs/<path>} (and
 * {@code hanging/<path>}).
 */
public final class SignWoodTypes {
    private SignWoodTypes() {}

    /** The wood type of the sign element {@code id}, copying {@code base}. */
    public static WoodType of(Identifier id, WoodType base) {
        return WoodTypeBuilder.copyOf(base).register(id, base.setType());
    }
}
