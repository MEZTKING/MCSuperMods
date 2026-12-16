package dev.mcsupermods.runtime.platform;

import com.mojang.brigadier.CommandDispatcher;
import net.minecraft.commands.CommandBuildContext;
import net.minecraft.commands.CommandSourceStack;
import net.neoforged.neoforge.common.NeoForge;
import net.neoforged.neoforge.event.RegisterCommandsEvent;

/**
 * Loader seam Commands (ADR 0159 D3; B1408), NeoForge: adding commands to the server's dispatcher, through NeoForge's
 * {@code RegisterCommandsEvent}, which the server posts when it builds its commands and again on every data pack reload.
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
        NeoForge.EVENT_BUS.addListener(RegisterCommandsEvent.class,
                event -> registrar.register(event.getDispatcher(), event.getBuildContext()));
    }
}
