package dev.mcsupermods.runtime.client;

import java.util.List;
import java.util.function.Supplier;
import net.fabricmc.fabric.api.client.keymapping.v1.KeyMappingHelper;
import net.fabricmc.fabric.api.client.rendering.v1.ModelLayerRegistry;
import net.fabricmc.fabric.api.client.screen.v1.Screens;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.components.AbstractWidget;
import net.minecraft.client.gui.screens.Overlay;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.model.geom.ModelLayerLocation;
import net.minecraft.client.model.geom.builders.LayerDefinition;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.network.chat.Component;
import net.minecraft.world.Difficulty;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.LevelSettings;
import net.minecraft.world.level.WorldDataConfiguration;
import net.minecraft.world.level.storage.LevelResource;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): the client calls the shared client code makes that differ between versions
 * (the dev client, controls, vehicles, boats). 26.x: the screen and the overlay are the GUI's ({@code Minecraft.gui}),
 * a player is told with {@code sendSystemMessage}, a level's settings hold its difficulty in
 * {@code DifficultySettings}, a resource's name is {@code id()}, and Fabric API's modules are
 * {@code client.keymapping.v1} and {@code ModelLayerRegistry}.
 */
public final class ClientCalls {
    private ClientCalls() {}

    /** The screen open now, or null. */
    public static Screen screen(Minecraft mc) {
        return mc.gui.screen();
    }

    /** The overlay shown now (the loading overlay), or null. */
    public static Overlay overlay(Minecraft mc) {
        return mc.gui.overlay();
    }

    /** Opens {@code screen} (null closes the open one). */
    public static void setScreen(Minecraft mc, Screen screen) {
        mc.gui.setScreen(screen);
    }

    /** Shows {@code message} to {@code player} in the chat. */
    public static void tell(LocalPlayer player, Component message) {
        player.sendSystemMessage(message);
    }

    /** The widgets (buttons and others) of {@code screen}. */
    public static List<AbstractWidget> widgets(Screen screen) {
        return Screens.getWidgets(screen);
    }

    /** Registers {@code mapping} with Fabric API so it appears in vanilla's Controls screen; returns it. */
    public static KeyMapping registerKeyMapping(KeyMapping mapping) {
        return KeyMappingHelper.registerKeyMapping(mapping);
    }

    /** Registers the entity model layer {@code layer} with the model {@code definition} gives. */
    public static void registerModelLayer(ModelLayerLocation layer, Supplier<LayerDefinition> definition) {
        ModelLayerRegistry.registerModelLayer(layer, definition::get);
    }

    /** The name of a world folder's {@code level.dat}. */
    public static String levelDataFile() {
        return LevelResource.LEVEL_DATA_FILE.id();
    }

    /** The settings of a new world: its name, game mode, difficulty, whether hardcore, whether commands are allowed. */
    public static LevelSettings levelSettings(String name, GameType gameType, Difficulty difficulty, boolean hardcore,
            boolean allowCommands) {
        var difficultySettings = new LevelSettings.DifficultySettings(difficulty, hardcore, false);
        return new LevelSettings(name, gameType, difficultySettings, allowCommands, WorldDataConfiguration.DEFAULT);
    }
}
