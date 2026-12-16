package dev.mcsupermods.runtime.platform;

import net.fabricmc.fabric.api.gamerule.v1.GameRuleBuilder;
import net.minecraft.resources.Identifier;
import net.minecraft.world.level.gamerules.GameRule;
import net.minecraft.world.level.gamerules.GameRuleCategory;

/**
 * Loader seam GameRules (ADR 0159 D3; ADR 0111 D5), Fabric: a project game rule registered under its id in its category,
 * through Fabric API's {@code GameRuleBuilder}.
 */
public final class GameRules {
    private GameRules() {}

    /** Registers a true-or-false rule. */
    public static GameRule<Boolean> registerBoolean(Identifier id, boolean defaultValue, GameRuleCategory category) {
        return GameRuleBuilder.forBoolean(defaultValue).category(category).buildAndRegister(id);
    }

    /** Registers a whole-number rule between {@code min} and {@code max}. */
    public static GameRule<Integer> registerInteger(Identifier id, int defaultValue, GameRuleCategory category, int min, int max) {
        return GameRuleBuilder.forInteger(defaultValue).category(category).range(min, max).buildAndRegister(id);
    }
}
