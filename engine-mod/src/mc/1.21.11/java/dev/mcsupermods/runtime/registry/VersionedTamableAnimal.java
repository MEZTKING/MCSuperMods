package dev.mcsupermods.runtime.registry;

import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.TamableAnimal;
import net.minecraft.world.level.Level;

/**
 * Version seam (ADR 0038 D2, ADR 0072, ADR 0158 D8): vanilla's {@link TamableAnimal}, which {@code MsmAnimal} extends,
 * with the members that differ between versions turned into version-free hooks. 1.21.11: {@code AgeableMob} has no
 * {@code getBabyStartAge()}, and its {@code setBaby(boolean)} is not final (checked with {@code javap}, 2026-12-16), so
 * a mob made a baby (a spawn egg, summoning, breeding) takes vanilla's start age first and then the hook's.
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
    public void setBaby(boolean baby) {
        super.setBaby(baby);
        if (baby) {
            int vanilla = getAge();
            int own = babyStartAge(vanilla);
            if (own != vanilla) {
                setAge(own);
            }
        }
    }
}
