package dev.mcsupermods.runtime.platform;

import com.mojang.brigadier.arguments.BoolArgumentType;
import com.mojang.brigadier.arguments.IntegerArgumentType;
import com.mojang.serialization.Codec;
import net.minecraft.core.Registry;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.world.flag.FeatureFlagSet;
import net.minecraft.world.level.gamerules.GameRule;
import net.minecraft.world.level.gamerules.GameRuleCategory;
import net.minecraft.world.level.gamerules.GameRuleType;
import net.minecraft.world.level.gamerules.GameRuleTypeVisitor;

/**
 * Loader seam GameRules (ADR 0159 D3; ADR 0111 D5; B1408), NeoForge 26.3: a project game rule registered under its id in
 * its category, through vanilla's game rule constructor and registry (vanilla's own helpers take a path in its own
 * namespace only); 26.3's constructor takes Brigadier's argument types. A true-or-false rule counts as 1 or 0 in command
 * results, a whole number as itself, as vanilla's.
 */
public final class GameRules {
    private GameRules() {}

    /** Registers a true-or-false rule. */
    public static GameRule<Boolean> registerBoolean(Identifier id, boolean defaultValue, GameRuleCategory category) {
        return Registry.register(BuiltInRegistries.GAME_RULE, id, new GameRule<>(category, GameRuleType.BOOL, BoolArgumentType.bool(),
                GameRuleTypeVisitor::visitBoolean, Codec.BOOL, value -> value ? 1 : 0, defaultValue, FeatureFlagSet.of()));
    }

    /** Registers a whole-number rule between {@code min} and {@code max}. */
    public static GameRule<Integer> registerInteger(Identifier id, int defaultValue, GameRuleCategory category, int min, int max) {
        return Registry.register(BuiltInRegistries.GAME_RULE, id, new GameRule<>(category, GameRuleType.INT,
                IntegerArgumentType.integer(min, max), GameRuleTypeVisitor::visitInteger, Codec.intRange(min, max), value -> value,
                defaultValue, FeatureFlagSet.of()));
    }
}
