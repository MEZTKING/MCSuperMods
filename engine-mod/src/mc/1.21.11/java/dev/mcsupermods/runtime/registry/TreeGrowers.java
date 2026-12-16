package dev.mcsupermods.runtime.registry;

import java.util.Optional;
import net.minecraft.resources.Identifier;
import net.minecraft.world.level.block.grower.TreeGrower;

/**
 * Version seam (ADR 0038 D2, ADR 0068 D4, D8, ADR 0158 D8): the {@link TreeGrower} of a project sapling, holding
 * configured feature keys only (the server looks them up when the sapling grows); the keys come from
 * {@link ConfiguredFeatures#key}. 1.21.11: the constructor takes a name, which goes into a static name map used by
 * {@code TreeGrower.CODEC} as on 26.3, then the optional mega tree, tree and flower tree, one of each (no weighted lists
 * and no separate shortest tree; checked with {@code javap}, 2026-12-16). The name is the sapling's id
 * ({@code <ns>:<path>}), so no vanilla grower is replaced.
 */
public final class TreeGrowers {
    private TreeGrowers() {}

    /**
     * @param sapling the sapling's id, the grower's name
     * @param tree the tree grown normally
     * @param megaTree the 2x2 tree; empty for none
     * @param flowerTree the tree grown when flowers are near
     */
    public static TreeGrower create(String sapling, Identifier tree, Optional<Identifier> megaTree, Identifier flowerTree) {
        return new TreeGrower(sapling, megaTree.map(ConfiguredFeatures::key), Optional.of(ConfiguredFeatures.key(tree)),
                Optional.of(ConfiguredFeatures.key(flowerTree)));
    }
}
