package dev.mcsupermods.paper.commands;

import com.mojang.brigadier.CommandDispatcher;
import com.mojang.brigadier.tree.LiteralCommandNode;
import io.papermc.paper.command.brigadier.BasicCommand;
import io.papermc.paper.command.brigadier.CommandRegistrationFlag;
import io.papermc.paper.command.brigadier.CommandSourceStack;
import io.papermc.paper.command.brigadier.Commands;
import io.papermc.paper.plugin.configuration.PluginMeta;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Set;
import net.kyori.adventure.text.ComponentLike;
import org.bukkit.Location;
import org.bukkit.command.CommandSender;
import org.bukkit.entity.Entity;
import org.bukkit.entity.Player;

/**
 * A stand-in for the registrar Paper hands the {@code COMMANDS} handler (MockBukkit has none): a plain Brigadier
 * dispatcher that takes each tree as given. A server hands a fresh one at every {@code /minecraft:reload}; so do the
 * tests. {@link Source} is a command's source: where, who sent it and the entity it runs as.
 */
public final class FakeCommands implements Commands {
    private final CommandDispatcher<CommandSourceStack> dispatcher = new CommandDispatcher<>();
    /** The description each literal was registered with, in order. */
    public final List<String> descriptions = new ArrayList<>();

    /** A command source: {@code executor} null for the console and a command block. */
    public record Source(Location location, CommandSender sender, Entity executor) implements CommandSourceStack {
        @Override
        public Location getLocation() {
            return location.clone();
        }

        @Override
        public CommandSender getSender() {
            return sender;
        }

        @Override
        public Entity getExecutor() {
            return executor;
        }

        @Override
        public Player getPlayerOrThrow() {
            return (Player) executor;
        }

        @Override
        public Entity getEntityOrThrow() {
            return executor;
        }

        @Override
        public CommandSourceStack withLocation(Location at) {
            return new Source(at, sender, executor);
        }

        @Override
        public CommandSourceStack withExecutor(Entity entity) {
            return new Source(location, sender, entity);
        }

        @Override
        public void sendReply(ComponentLike message) {}

        @Override
        public void sendSuccess(ComponentLike message, boolean broadcast) {}

        @Override
        public void sendFailure(ComponentLike message) {}
    }

    @Override
    public CommandDispatcher<CommandSourceStack> getDispatcher() {
        return dispatcher;
    }

    @Override
    public Set<String> register(LiteralCommandNode<CommandSourceStack> node, String description, Collection<String> aliases) {
        dispatcher.getRoot().addChild(node);
        descriptions.add(node.getLiteral() + ": " + description);
        return Set.of(node.getLiteral());
    }

    @Override
    public Set<String> register(PluginMeta meta, LiteralCommandNode<CommandSourceStack> node, String description, Collection<String> aliases) {
        return register(node, description, aliases);
    }

    @Override
    public Set<String> registerWithFlags(PluginMeta meta, LiteralCommandNode<CommandSourceStack> node, String description,
            Collection<String> aliases, Set<CommandRegistrationFlag> flags) {
        return register(node, description, aliases);
    }

    @Override
    public Set<String> register(String label, String description, Collection<String> aliases, BasicCommand command) {
        throw new UnsupportedOperationException("the runtime registers Brigadier trees only");
    }

    @Override
    public Set<String> register(PluginMeta meta, String label, String description, Collection<String> aliases, BasicCommand command) {
        throw new UnsupportedOperationException("the runtime registers Brigadier trees only");
    }
}
