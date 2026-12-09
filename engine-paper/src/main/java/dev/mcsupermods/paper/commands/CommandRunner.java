package dev.mcsupermods.paper.commands;

import com.google.gson.JsonObject;
import com.mojang.brigadier.context.CommandContext;
import com.mojang.brigadier.exceptions.CommandSyntaxException;
import dev.mcsupermods.paper.actions.ActionRunner;
import dev.mcsupermods.paper.actions.ActionSource;
import dev.mcsupermods.paper.actions.EventAction;
import dev.mcsupermods.paper.bootstrap.MsmLog;
import dev.mcsupermods.paper.content.PaperIndex.Argument;
import dev.mcsupermods.paper.content.PaperIndex.Command;
import dev.mcsupermods.paper.content.PaperIndex.Entry;
import dev.mcsupermods.paper.content.PaperIndex.EventCommand;
import dev.mcsupermods.paper.content.PaperIndex.Runs;
import dev.mcsupermods.paper.scripts.ScriptHost;
import io.papermc.paper.command.brigadier.CommandSourceStack;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Supplier;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.NamedTextColor;
import net.kyori.adventure.text.serializer.plain.PlainTextComponentSerializer;
import org.bukkit.Bukkit;
import org.bukkit.Location;
import org.bukkit.command.CommandException;
import org.bukkit.command.CommandSender;
import org.bukkit.entity.Entity;

/**
 * Runs a registered command (as the Fabric runtime's {@code MsmCommands.run}, over Paper's API). Its arguments are read
 * once ({@link ArgumentValues#value}), then, by what the command runs:
 *
 * <ul>
 *   <li>{@code function}: {@code function <id> {...}} runs as and at the source ({@link FunctionLine}), dispatched by a
 *       sender with the console's permissions whose feedback is dropped but for failures, which are logged. A command
 *       run from inside another runs after it finishes (B780 P9), as on Fabric, where it is queued in the running
 *       command's execution.</li>
 *   <li>{@code signal}: the function bridge's signal (ADR 0115 D5) is logged and counted.</li>
 *   <li>{@code event}: the command's own event (ADR 0144 D5): its actions run in order ({@link ActionRunner}), a
 *       {@code run_script} among them with the arguments as its {@code ActionEvent.args}.</li>
 * </ul>
 *
 * Then, for every command, the script event {@code command} fires in the plugin's script host with the command's id,
 * the entity that ran it and its arguments: this is how a signal's word reaches the rules that listen for it
 * ({@code <namespace>:msm_signal} with the argument {@code signal}). The rule runs at once, inside the command, with no
 * extra deferral (B1096 PR4): its API steps act at once and its command steps once this command returns, in their own
 * order, before the function's next line. The command returns 1.
 */
public final class CommandRunner {
    private final MsmLog log;
    private final ActionRunner actions;
    private final AtomicLong signals = new AtomicLong();
    private volatile ScriptHost scripts;
    private volatile CommandSender quietSender;
    private final Supplier<CommandSender> functionSender;

    public CommandRunner(MsmLog log) {
        this(log, null);
    }

    /** With the sender a function command's line is dispatched by ({@code null}: the quiet sender); for the unit tests. */
    CommandRunner(MsmLog log, Supplier<CommandSender> functionSender) {
        this.log = log;
        this.actions = new ActionRunner(log, () -> scripts);
        this.functionSender = functionSender != null ? functionSender : this::quietSender;
    }

    /**
     * The plugin's script host, or null for none: the plugin class hands it over once it has started it, and again each
     * time it starts a new one. Until then a command still runs; only its {@code command} event has no listener.
     */
    public void scripts(ScriptHost host) {
        scripts = host;
    }

    /** The script host the {@code command} event goes to now, or null. */
    public ScriptHost scripts() {
        return scripts;
    }

    /** How many signals have fired since the server started. */
    public long signalCount() {
        return signals.get();
    }

    /**
     * Runs {@code command} with its first {@code present} arguments; {@code event} is the actions of a command that runs
     * its own event ({@link CommandRegistrar} reads them once), empty for any other.
     */
    public int run(Entry command, List<EventAction> event, CommandContext<CommandSourceStack> context, int present)
            throws CommandSyntaxException {
        CommandSourceStack source = context.getSource();
        Map<String, MacroValue> macros = new LinkedHashMap<>();
        JsonObject args = new JsonObject();
        for (int i = 0; i < present; i++) {
            Argument argument = command.arguments().get(i);
            ArgumentValues.Value value = ArgumentValues.value(context, argument);
            macros.put(argument.name(), value.macro());
            args.add(argument.name(), value.script());
        }
        Entity executor = source.getExecutor();
        switch (command) {
            case Command c -> {
                switch (c.runs()) {
                    case Runs.Function function -> dispatch(c, FunctionLine.of(sourceOf(source), function.id(), macros));
                    case Runs.Signal signal -> {
                        MacroValue word = c.arguments().isEmpty() ? null : macros.get(c.arguments().getFirst().name());
                        long n = signals.incrementAndGet();
                        // The spike's shape, which tools/run-paper-server counts (B787):
                        // [msm_paper] <mod> signal #<n> msm_signal_<ns> <word> (sender=<name> executor=<name|none>)
                        log.infoRaw(MsmLog.PREFIX + " " + log.plugin() + " signal #" + n + " " + c.label() + " "
                                + (word instanceof MacroValue.TextValue text ? text.value() : "") + " (sender="
                                + source.getSender().getName() + " executor=" + (executor == null ? "none" : executor.getName()) + ")");
                    }
                }
            }
            case EventCommand e -> actions.run(e.commandId(), event, new ActionSource(source.getLocation(), executor, args));
        }
        ScriptHost host = scripts;
        if (host != null && !host.stopping()) {
            Location at = source.getLocation();
            host.fireCommand(command.commandId(), at.getWorld(), executor, args);
        }
        return 1;
    }

    /** Where and as whom the command ran. */
    static FunctionLine.Source sourceOf(CommandSourceStack source) {
        Location at = source.getLocation();
        String dimension = at.getWorld() == null ? "minecraft:overworld" : at.getWorld().getKey().asString();
        Entity executor = source.getExecutor();
        return new FunctionLine.Source(dimension, at.getX(), at.getY(), at.getZ(), at.getYaw(), at.getPitch(),
                executor == null ? null : executor.getUniqueId());
    }

    private void dispatch(Command command, String line) {
        try {
            if (!Bukkit.dispatchCommand(functionSender.get(), line)) {
                log.error("/" + command.label() + " could not run its function (" + line + ")");
            }
        } catch (CommandException e) {
            log.error("/" + command.label() + " could not run its function: " + MsmLog.words(e.getCause() == null ? e : e.getCause()));
        }
    }

    /**
     * A sender with the console's permissions whose feedback ("Running function ...") is dropped, but for failures (red,
     * as the game styles them), which go to the log as warnings so a server owner sees why a function did not run.
     */
    private CommandSender quietSender() {
        CommandSender sender = quietSender;
        if (sender == null) {
            sender = Bukkit.getServer().createCommandSender(feedback -> {
                if (isFailure(feedback)) {
                    log.warn("a command's function: " + PlainTextComponentSerializer.plainText().serialize(feedback));
                }
            });
            quietSender = sender;
        }
        return sender;
    }

    /** Whether {@code feedback} is a failure: the game sends those in red. */
    static boolean isFailure(Component feedback) {
        if (NamedTextColor.RED.equals(feedback.color())) {
            return true;
        }
        for (Component child : feedback.children()) {
            if (isFailure(child)) {
                return true;
            }
        }
        return false;
    }
}
