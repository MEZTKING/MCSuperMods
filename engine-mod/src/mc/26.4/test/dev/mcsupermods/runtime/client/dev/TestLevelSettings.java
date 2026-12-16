package dev.mcsupermods.runtime.client.dev;

import net.minecraft.world.Difficulty;
import net.minecraft.world.level.LevelSettings;
import net.minecraft.world.level.WorldDataConfiguration;

/**
 * Version seam for the unit tests (ADR 0038 D2, ADR 0158 D8; B1395): what a new world's settings say. 26.x keeps the
 * difficulty, hardcore and the lock together in {@code difficultySettings()}.
 */
final class TestLevelSettings {
    private TestLevelSettings() {}

    /** 26.x's settings need nothing of the game's registries. */
    static void prepare() {}

    static Difficulty difficulty(LevelSettings settings) {
        return settings.difficultySettings().difficulty();
    }

    static boolean hardcore(LevelSettings settings) {
        return settings.difficultySettings().hardcore();
    }

    static boolean locked(LevelSettings settings) {
        return settings.difficultySettings().locked();
    }

    static WorldDataConfiguration dataConfiguration(LevelSettings settings) {
        return settings.dataConfiguration();
    }
}
