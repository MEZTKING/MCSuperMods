package dev.mcsupermods.paper.commands;

import com.mojang.brigadier.arguments.StringArgumentType;
import com.mojang.brigadier.context.CommandContext;
import com.mojang.brigadier.exceptions.CommandSyntaxException;
import dev.mcsupermods.paper.bootstrap.MsmLog;
import dev.mcsupermods.paper.content.PaperIndex.Command;
import dev.mcsupermods.paper.content.PaperIndex.Runs;
import io.papermc.paper.command.brigadier.CommandSourceStack;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.NamedTextColor;
import net.kyori.adventure.text.serializer.plain.PlainTextComponentSerializer;
import org.bukkit.Bukkit;
import org.bukkit.Location;
import org.bukkit.command.CommandException;
import org.bukkit.command.CommandSender;
import org.bukkit.entity.Entity;

/**
 * Runs a registered command (as the Fabric runtime's {@code MsmCommands.run}, over Paper's API):
 *
 * <ul>
 *   <li>{@code function}: the arguments are read ({@link ArgumentValues}) and {@code function <id> {...}} runs as and at
 *       the source ({@link FunctionLine}), dispatched by a sender with the console's permissions whose feedback is
 *       dropped but for failures, which are logged. A command run from inside another runs after it finishes
 *       (B780 P9), as on Fabric, where it is queued in the running command's execution.</li>
 *   <li>{@code signal}: the function bridge's signal (ADR 0115 D5) is logged and counted. Rules do not run on Paper yet
 *       (reserve B793), so nothing else acts on it.</li>
 * </ul>
 *
 * The command returns 1.
 */
public final class CommandRunner {
    private final MsmLog log;
    private final AtomicLong signals = new AtomicLong();
    private volatile CommandSender quietSender;

    public CommandRunner(MsmLog log) {
        this.log = log;
    }

    /** How many signals have fired since the server started. */
    public long signalCount() {
        return signals.get();
    }

    /** Runs {@code command} with its first {@code present} arguments. */
    public int run(Command command, CommandContext<CommandSourceStack> context, int present) throws CommandSyntaxException {
        CommandSourceStack source = context.getSource();
        return switch (command.runs()) {
            case Runs.Function function -> {
                Map<String, MacroValue> macros = new LinkedHashMap<>();
                for (int i = 0; i < present; i++) {
                    macros.put(command.arguments().get(i).name(), ArgumentValues.read(context, command.arguments().get(i)));
                }
                dispatch(command, FunctionLine.of(sourceOf(source), function.id(), macros));
                yield 1;
            }
            case Runs.Signal signal -> {
                String word = StringArgumentType.getString(context, command.arguments().getFirst().name());
                long n = signals.incrementAndGet();
                // The spike's shape, which tools/run-paper-server counts (B787):
                // [msm_paper] <mod> signal #<n> msm_signal_<ns> <word> (sender=<name> executor=<name|none>)
                Entity executor = source.getExecutor();
                log.infoRaw(MsmLog.PREFIX + " " + log.plugin() + " signal #" + n + " " + command.label() + " " + word + " (sender="
                        + source.getSender().getName() + " executor=" + (executor == null ? "none" : executor.getName()) + ")");
                yield 1;
            }
        };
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
            if (!Bukkit.dispatchCommand(quietSender(), line)) {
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
