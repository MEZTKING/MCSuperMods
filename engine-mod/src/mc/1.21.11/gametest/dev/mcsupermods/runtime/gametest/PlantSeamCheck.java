package dev.mcsupermods.runtime.gametest;

import com.google.gson.JsonPrimitive;
import com.mojang.serialization.JsonOps;
import dev.mcsupermods.runtime.registry.types.MsmSaplingBlock;
import java.util.Optional;
import net.minecraft.world.level.block.grower.TreeGrower;

/**
 * Version seam for the runtime GameTests (ADR 0038 D2, ADR 0068 D8): the seams {@code TreeGrowers} and {@code Leaves}.
 * 1.21.11: a project sapling's grower is in {@code TreeGrower}'s name map under the sapling's id (so {@code
 * TreeGrower.CODEC} resolves it and no vanilla name is taken); leaves have no ambient sound player (checked with {@code
 * javap}, 2026-12-16), so there is no "no ambient sound" argument to check.
 */
final class PlantSeamCheck {
    private PlantSeamCheck() {}

    /** A problem with the sapling's grower, or null. */
    static String growerProblem(MsmSaplingBlock sapling) {
        String name = sapling.driver().id().toString();
        Optional<TreeGrower> byName = TreeGrower.CODEC.parse(JsonOps.INSTANCE, new JsonPrimitive(name)).result();
        if (byName.isEmpty() || byName.get() != sapling.treeGrower()) {
            return "TreeGrower.CODEC resolves '" + name + "' to " + byName + ", not the sapling's grower";
        }
        Optional<TreeGrower> oak = TreeGrower.CODEC.parse(JsonOps.INSTANCE, new JsonPrimitive("oak")).result();
        if (oak.isEmpty() || oak.get() != TreeGrower.OAK) {
            return "the vanilla grower 'oak' was replaced: " + oak;
        }
        return null;
    }

    /** A problem with the "no ambient sound" argument, or null: 1.21.11's leaves play no ambient sound at all. */
    static String leavesProblem() {
        return null;
    }
}
