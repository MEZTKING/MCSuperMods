package dev.mcsupermods.runtime.registry;

import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.TamableAnimal;
import net.minecraft.world.level.Level;

/**
 * Version seam (ADR 0038 D2, ADR 0072, ADR 0158 D8): vanilla's {@link TamableAnimal}, which {@code MsmAnimal} extends,
 * with the members that differ between versions turned into version-free hooks. 26.x: a baby's start age is
 * {@code AgeableMob.getBabyStartAge()}, which spawn eggs, summoning and breeding read.
 */
public abstract class VersionedTamableAnimal extends TamableAnimal {
    protected VersionedTamableAnimal(EntityType<? extends TamableAnimal> type, Level level) {
        super(type, level);
    }

    /** The age a baby starts at, given vanilla's ({@code -24000}); vanilla's by default. */
    protected int babyStartAge(int vanilla) {
        return vanilla;
    }

    @Override
    protected final int getBabyStartAge() {
        return babyStartAge(super.getBabyStartAge());
    }
}
