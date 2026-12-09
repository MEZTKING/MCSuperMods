package dev.mcsupermods.spike.b1096;

import com.mojang.brigadier.arguments.StringArgumentType;
import io.papermc.paper.command.brigadier.CommandSourceStack;
import io.papermc.paper.command.brigadier.Commands;
import io.papermc.paper.plugin.bootstrap.BootstrapContext;
import io.papermc.paper.plugin.bootstrap.PluginBootstrap;
import io.papermc.paper.plugin.lifecycle.event.LifecycleEventManager;
import io.papermc.paper.plugin.lifecycle.event.types.LifecycleEvents;
import java.net.URI;
import java.net.URL;
import org.bukkit.entity.Entity;

/**
 * B1096 throwaway bootstrapper: the spike's data pack (functions that send the signal) and three commands, registered in
 * the lifecycle handlers as B780 P9 requires: {@code msm_signal_<plugin>} (the bridge's signal: a word, fires the script
 * host's {@code command} event), {@code b1096cmd_<plugin>} (a project command whose event runs PR9's actions) and
 * {@code b1096} (the spike's console controls).
 */
public final class SpikeBootstrap implements PluginBootstrap {
    static int commandsRegistrations;

    @Override
    public void bootstrap(BootstrapContext context) {
        String name = context.getConfiguration().getName();
        LifecycleEventManager<BootstrapContext> manager = context.getLifecycleManager();
        manager.registerEventHandler(LifecycleEvents.DATAPACK_DISCOVERY, event -> {
            try {
                URL url = SpikeBootstrap.class.getResource("/b1096pack/pack.mcmeta");
                if (url == null) {
                    return;
                }
                String mcmeta = url.toURI().toString();
                event.registrar().discoverPack(URI.create(mcmeta.substring(0, mcmeta.length() - "/pack.mcmeta".length())),
                        "b1096pack");
            } catch (Exception e) {
                context.getLogger().error("[b1096] pack: " + e);
            }
        });
        manager.registerEventHandler(LifecycleEvents.COMMANDS, event -> {
            commandsRegistrations++;
            context.getLogger().info("[b1096] COMMANDS handler #" + commandsRegistrations + " cause=" + event.cause());
            Commands r = event.registrar();
            r.register(Commands.literal("msm_signal_" + name)
                    .then(Commands.argument("word", StringArgumentType.greedyString()).executes(ctx -> {
                        CommandSourceStack s = ctx.getSource();
                        SpikePlugin.signal(StringArgumentType.getString(ctx, "word"), s.getSender(), s.getExecutor());
                        return 1;
                    })).build(), "B1096 signal");
            r.register(Commands.literal("b1096cmd_" + name)
                    .then(Commands.argument("actions", StringArgumentType.greedyString()).executes(ctx -> {
                        CommandSourceStack s = ctx.getSource();
                        Entity self = s.getExecutor();
                        SpikePlugin.commandEvent(StringArgumentType.getString(ctx, "actions"), s.getSender(), self, s.getLocation());
                        return 1;
                    })).build(), "B1096 command event");
            r.register(Commands.literal("b1096" + (name.equals("b1096spike") ? "" : "_" + name))
                    .then(Commands.argument("args", StringArgumentType.greedyString()).executes(ctx -> {
                        SpikePlugin.control(StringArgumentType.getString(ctx, "args"), ctx.getSource().getSender());
                        return 1;
                    })).build(), "B1096 controls");
        });
    }
}
