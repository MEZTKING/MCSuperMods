package dev.mcsupermods.runtime.client;

import dev.mcsupermods.runtime.platform.ClientEvents;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Supplier;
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
 * The client calls the shared client code makes that differ between versions and loaders (the dev client, controls,
 * vehicles, boats), NeoForge (ADR 0159 D3; B1408). 26.x: the screen and the overlay are the GUI's
 * ({@code Minecraft.gui}), a player is told with {@code sendSystemMessage}, a level's settings hold its difficulty in
 * {@code DifficultySettings}, a resource's name is {@code id()}; a screen's widgets are its renderables, and key mappings
 * and model layers go to NeoForge's {@code RegisterKeyMappingsEvent} and layer definitions event.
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
        List<AbstractWidget> widgets = new ArrayList<>();
        for (var renderable : screen.renderables) {
            if (renderable instanceof AbstractWidget widget) {
                widgets.add(widget);
            }
        }
        return widgets;
    }

    /** Registers {@code mapping} with Fabric API so it appears in vanilla's Controls screen; returns it. */
    public static KeyMapping registerKeyMapping(KeyMapping mapping) {
        ClientEvents.keyMapping(mapping);
        return mapping;
    }

    /** Registers the entity model layer {@code layer} with the model {@code definition} gives. */
    public static void registerModelLayer(ModelLayerLocation layer, Supplier<LayerDefinition> definition) {
        ClientEvents.layerDefinition(layer, definition);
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
