package dev.mcsupermods.runtime.registry.types;

import net.fabricmc.fabric.api.object.builder.v1.block.type.WoodTypeBuilder;
import net.minecraft.resources.Identifier;
import net.minecraft.world.level.block.state.properties.WoodType;

/**
 * Version seam (ADR 0038 D2, ADR 0094 D6 and D12, ADR 0158 D8): a project sign's own wood type, named {@code id}, with the
 * sounds and block set type of {@code base}. 26.x: built with Fabric's builder and not registered, as a sign's board is
 * the project's own block model (B440).
 */
public final class SignWoodTypes {
    private SignWoodTypes() {}

    /** The wood type of the sign element {@code id}, copying {@code base}. */
    public static WoodType of(Identifier id, WoodType base) {
        return WoodTypeBuilder.copyOf(base).build(id, base.setType());
    }
}
