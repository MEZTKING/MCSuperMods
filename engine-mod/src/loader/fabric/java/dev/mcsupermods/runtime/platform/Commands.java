package dev.mcsupermods.runtime.platform;

import com.mojang.brigadier.CommandDispatcher;
import net.fabricmc.fabric.api.command.v2.CommandRegistrationCallback;
import net.minecraft.commands.CommandBuildContext;
import net.minecraft.commands.CommandSourceStack;

/**
 * Loader seam Commands (ADR 0159 D3), Fabric: adding commands to the server's dispatcher, through Fabric API's
 * {@code CommandRegistrationCallback}, which runs when the server builds its commands and again on every data pack
 * reload.
 */
public final class Commands {
    private Commands() {}

    /** Adds commands to a fresh dispatcher. */
    @FunctionalInterface
    public interface Registrar {
        void register(CommandDispatcher<CommandSourceStack> dispatcher, CommandBuildContext buildContext);
    }

    /** Calls {@code registrar} each time the server builds its commands. */
    public static void register(Registrar registrar) {
        CommandRegistrationCallback.EVENT.register((dispatcher, buildContext, selection) -> registrar.register(dispatcher, buildContext));
    }
}
