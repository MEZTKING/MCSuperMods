package dev.mcsupermods.paper.games;

import dev.mcsupermods.paper.bootstrap.MsmLog;
import dev.mcsupermods.paper.content.PaperIndex;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.zip.ZipFile;
import org.bukkit.Bukkit;
import org.bukkit.plugin.Plugin;
import org.bukkit.scheduler.BukkitTask;

/**
 * The games extras of one plugin jar (ADR 0134 D5, B784): each game file the index names is read ({@link GameFile}) and
 * its settings become extras, registered as listeners and told of every tick and of each change of their round's state.
 * Logs one line per game: {@code [msm_paper] <mod>: <game> on Paper: <settings>}.
 */
public final class Games {
    private final List<Running> games;
    private final BukkitTask task;
    private long tick;

    /** One game and its extras. */
    record Running(GameContext context, List<Extra> extras) {}

    private Games(List<Running> games, Plugin plugin) {
        this.games = List.copyOf(games);
        this.task = games.isEmpty() ? null : Bukkit.getScheduler().runTaskTimer(plugin, this::tick, 1L, 1L);
    }

    /** Reads the index's game files from {@code plugin}'s jar ({@code jar}, for the advancements) and starts their extras. */
    public static Games start(Plugin plugin, File jar, PaperIndex index, MsmLog log) {
        GameCommands commands = new GameCommands(log);
        List<Running> running = new ArrayList<>();
        KillCredit credit = null;
        for (String path : index.games()) {
            Optional<GameFile> read = read(plugin, path, log);
            if (read.isEmpty() || !read.get().anySetting()) {
                continue;
            }
            GameFile file = read.get();
            GameContext context = new GameContext(plugin, log, file, commands);
            List<Extra> extras = new ArrayList<>();
            file.ban().ifPresent(ban -> extras.add(new RealTimeBan(context, ban)));
            file.protect().ifPresent(protect -> extras.add(new BlockProtection(context, protect)));
            if (file.noDeathScreen()) {
                if (credit == null) {
                    credit = killCredit(jar, index.pack(), log);
                }
                extras.add(new NoDeathScreen(context, credit));
            }
            if (!file.shops().isEmpty() || file.kits().isPresent()) {
                extras.add(new ChestMenus(context, file.shops(), file.kits()));
            }
            if (file.freshWorld()) {
                extras.add(new FreshWorld(context));
            }
            for (Extra extra : extras) {
                Bukkit.getPluginManager().registerEvents(extra, plugin);
            }
            log.info(file.name() + " (" + file.game() + ") on Paper: "
                    + String.join(", ", extras.stream().map(Extra::setting).toList()));
            running.add(new Running(context, extras));
        }
        return new Games(running, plugin);
    }

    private static Optional<GameFile> read(Plugin plugin, String path, MsmLog log) {
        String text;
        try (InputStream in = plugin.getResource(path)) {
            if (in == null) {
                log.error(path + " is named by the index but is not in this jar; its game's Paper settings are off");
                return Optional.empty();
            }
            text = new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            log.error(path + " could not be read (" + MsmLog.words(e) + "); its game's Paper settings are off");
            return Optional.empty();
        }
        GameFile.Result result = GameFile.read(path, text);
        result.warnings().forEach(log::warn);
        result.errors().forEach(log::error);
        return result.file();
    }

    private static KillCredit killCredit(File jar, String pack, MsmLog log) {
        if (jar == null || !jar.isFile()) {
            return new KillCredit(List.of());
        }
        try (ZipFile zip = new ZipFile(jar)) {
            return KillCredit.scan(zip, pack, log);
        } catch (IOException e) {
            log.warn("the jar's advancements could not be read (" + MsmLog.words(e) + "); kills in a round with no death screen "
                    + "complete no advancement");
            return new KillCredit(List.of());
        }
    }

    private void tick() {
        tick++;
        for (Running game : games) {
            RoundWatch watch = game.context().watch();
            boolean changed = watch.update();
            for (Extra extra : game.extras()) {
                try {
                    if (changed) {
                        extra.stateChanged(watch.previous(), watch.state());
                    }
                    extra.tick(tick);
                } catch (RuntimeException e) {
                    game.context().log().error(game.context().file().name() + ": " + extra.setting() + " failed: " + MsmLog.words(e));
                }
            }
        }
    }

    /** How many games have extras. */
    public int count() {
        return games.size();
    }

    /** Stops the extras (the plugin is being disabled). */
    public void stop() {
        if (task != null) {
            task.cancel();
        }
        for (Running game : games) {
            game.extras().forEach(Extra::disable);
        }
    }
}
