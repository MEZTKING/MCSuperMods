package dev.mcsupermods.runtime.client;

import java.util.List;
import java.util.function.Supplier;
import net.fabricmc.fabric.api.client.keybinding.v1.KeyBindingHelper;
import net.fabricmc.fabric.api.client.rendering.v1.EntityModelLayerRegistry;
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
import net.minecraft.world.level.gamerules.GameRules;
import net.minecraft.world.level.storage.LevelResource;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): the client calls the shared client code makes that differ between versions
 * (the dev client, controls, vehicles, boats). 1.21.11 (checked with {@code javap}, 2026-12-16): the screen and the
 * overlay are {@code Minecraft}'s own ({@code screen}, {@code getOverlay()}, {@code setScreen}), a player is told with
 * {@code displayClientMessage}, a level's settings take the difficulty, hardcore and fresh game rules in its
 * constructor, a resource's name is {@code getId()}, and Fabric API's modules are {@code fabric-key-binding-api-v1}
 * ({@code KeyBindingHelper}) and {@code EntityModelLayerRegistry}; {@code Screens.getButtons} lists a screen's widgets.
 */
public final class ClientCalls {
    private ClientCalls() {}

    /** The screen open now, or null. */
    public static Screen screen(Minecraft mc) {
        return mc.screen;
    }

    /** The overlay shown now (the loading overlay), or null. */
    public static Overlay overlay(Minecraft mc) {
        return mc.getOverlay();
    }

    /** Opens {@code screen} (null closes the open one). */
    public static void setScreen(Minecraft mc, Screen screen) {
        mc.setScreen(screen);
    }

    /** Shows {@code message} to {@code player} in the chat. */
    public static void tell(LocalPlayer player, Component message) {
        player.displayClientMessage(message, false);
    }

    /** The widgets (buttons and others) of {@code screen}. */
    public static List<AbstractWidget> widgets(Screen screen) {
        return Screens.getButtons(screen);
    }

    /** Registers {@code mapping} with Fabric API so it appears in vanilla's Controls screen; returns it. */
    public static KeyMapping registerKeyMapping(KeyMapping mapping) {
        return KeyBindingHelper.registerKeyBinding(mapping);
    }

    /** Registers the entity model layer {@code layer} with the model {@code definition} gives. */
    public static void registerModelLayer(ModelLayerLocation layer, Supplier<LayerDefinition> definition) {
        EntityModelLayerRegistry.registerModelLayer(layer, definition::get);
    }

    /** The name of a world folder's {@code level.dat}. */
    public static String levelDataFile() {
        return LevelResource.LEVEL_DATA_FILE.getId();
    }

    /** The settings of a new world: its name, game mode, difficulty, whether hardcore, whether commands are allowed. */
    public static LevelSettings levelSettings(String name, GameType gameType, Difficulty difficulty, boolean hardcore,
            boolean allowCommands) {
        return new LevelSettings(name, gameType, hardcore, difficulty, allowCommands,
                new GameRules(WorldDataConfiguration.DEFAULT.enabledFeatures()), WorldDataConfiguration.DEFAULT);
    }
}
