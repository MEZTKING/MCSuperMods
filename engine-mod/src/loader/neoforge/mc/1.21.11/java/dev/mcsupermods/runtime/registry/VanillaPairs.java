package dev.mcsupermods.runtime.registry;

import dev.mcsupermods.runtime.loader.LoadReport;
import java.util.List;
import java.util.Optional;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.world.level.block.Block;

/**
 * Version seam (ADR 0105 D4 and its amendment after B503): the project's strip, flatten, till, wax, age and burn rules on
 * vanilla blocks ({@code msm:vanilla_block_rules}), NeoForge 26.3 (ADR 0159 D3; B1408). Strip, flatten, till and wax go
 * through the one use callback of {@link BlockExtras} and burn through {@link Flammability} ({@link
 * BlockExtras#applyRules}). {@code age} is not available here yet (a B1408 finding): vanilla's next-stage map is
 * immutable, Fabric's registry for it is not here, and NeoForge's route is its {@code oxidizables} data map, which a
 * runtime rule cannot fill; each age rule logs one warning and is skipped, as on 26.4. Called once at start-up, after
 * the registrar, so it also adds the own sounds' start-up warnings ({@link OwnSounds}) to the report.
 */
public final class VanillaPairs {
    private VanillaPairs() {}

    /** Applies the rules of the loaded definitions; returns the report with their problems and the own sounds' warnings. */
    public static LoadReport register(LoadReport report) {
        return BlockExtras.applyRules(report.withProblems(List.of(), OwnSounds.warnings()), VanillaPairs::age);
    }

    /** Whether {@code age} rules make vanilla blocks age (true on Fabric 26.3; false on 26.4 and on NeoForge 26.3). */
    public static boolean agesVanillaBlocks() {
        return false;
    }

    private static Optional<String> age(Block block, Block next, String source) {
        return Optional.of(source + ": age: " + BuiltInRegistries.BLOCK.getKey(block) + " -> " + BuiltInRegistries.BLOCK.getKey(next)
                + ": ageing vanilla blocks is not on this Minecraft version with NeoForge (26.3) yet (its route is NeoForge's "
                + "oxidizables data map); the rule is skipped");
    }
}
