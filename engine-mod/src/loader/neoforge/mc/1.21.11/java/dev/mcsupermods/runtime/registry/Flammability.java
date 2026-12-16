package dev.mcsupermods.runtime.registry;

import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.FireBlock;

/**
 * Version seam (ADR 0038 D2): fire odds for {@code msm:flammable} (ADR 0067 D3), NeoForge 26.3 (ADR 0159 D3; B1408):
 * vanilla's private {@code FireBlock.setFlammable(Block, int, int)} on {@code Blocks.FIRE} by its Mojang name, as on
 * 26.4 (NeoForge's flammability reads the fire block's odds unless a block says otherwise), in the order
 * {@code burn_odds}, {@code ignite_odds}. A failure is thrown to the registrar, which reports it as a load error.
 */
final class Flammability {
    private static Method setFlammable;

    private Flammability() {}

    static void register(Block block, int burnOdds, int igniteOdds) {
        try {
            if (setFlammable == null) {
                Method m = FireBlock.class.getDeclaredMethod("setFlammable", Block.class, int.class, int.class);
                m.setAccessible(true);
                setFlammable = m;
            }
            setFlammable.invoke(Blocks.FIRE, block, burnOdds, igniteOdds);
        } catch (NoSuchMethodException | IllegalAccessException | InvocationTargetException | RuntimeException e) {
            throw new IllegalStateException("msm:flammable could not be registered (FireBlock.setFlammable: " + e + ")", e);
        }
    }
}
