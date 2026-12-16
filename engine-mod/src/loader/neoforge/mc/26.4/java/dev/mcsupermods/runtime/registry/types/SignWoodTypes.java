package dev.mcsupermods.runtime.registry.types;

import net.minecraft.resources.Identifier;
import net.minecraft.world.level.block.state.properties.WoodType;

/**
 * A project sign's own wood type, NeoForge 26.4 (ADR 0094 D6 and D12; ADR 0159 D3; B1408), named {@code id}, with the
 * sounds and block set type of {@code base}: vanilla's public record constructor, not registered, as a sign's board is
 * the project's own block model (B440).
 */
public final class SignWoodTypes {
    private SignWoodTypes() {}

    /** The wood type {@code id} with {@code base}'s sounds and block set type. */
    public static WoodType of(Identifier id, WoodType base) {
        return new WoodType(id.toString(), base.setType(), base.blockSoundSet(), base.hangingSignSoundSet(), base.fenceGateClose(),
                base.fenceGateOpen());
    }
}
