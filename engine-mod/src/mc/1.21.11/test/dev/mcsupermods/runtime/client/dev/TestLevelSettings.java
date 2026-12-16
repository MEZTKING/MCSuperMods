package dev.mcsupermods.runtime.client.dev;

import net.minecraft.world.Difficulty;
import net.minecraft.world.level.LevelSettings;
import net.minecraft.world.level.WorldDataConfiguration;

/**
 * Version seam for the unit tests (ADR 0038 D2, ADR 0158 D8; B1395): what a new world's settings say. 1.21.11 keeps the
 * difficulty and hardcore on the settings themselves and has no lock there: a new world's difficulty is never locked
 * (the lock lives in the level's data once it exists).
 */
final class TestLevelSettings {
    private TestLevelSettings() {}

    /** 1.21.11's settings hold fresh game rules, which need the game's registries: they are bootstrapped first. */
    static void prepare() {
        net.minecraft.SharedConstants.tryDetectVersion();
        net.minecraft.server.Bootstrap.bootStrap();
    }

    static Difficulty difficulty(LevelSettings settings) {
        return settings.difficulty();
    }

    static boolean hardcore(LevelSettings settings) {
        return settings.hardcore();
    }

    static boolean locked(LevelSettings settings) {
        return false;
    }

    static WorldDataConfiguration dataConfiguration(LevelSettings settings) {
        return settings.getDataConfiguration();
    }
}
