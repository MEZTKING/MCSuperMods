package dev.mcsupermods.paper.scripts;

import io.papermc.paper.dialog.Dialog;
import io.papermc.paper.registry.RegistryAccess;
import io.papermc.paper.registry.RegistryKey;
import java.util.Map;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.title.Title;
import net.kyori.adventure.util.Ticks;
import org.bukkit.GameMode;
import org.bukkit.Material;
import org.bukkit.NamespacedKey;
import org.bukkit.Registry;
import org.bukkit.Statistic;
import org.bukkit.entity.Player;
import org.bukkit.inventory.ItemStack;
import org.mozilla.javascript.ScriptRuntime;
import org.mozilla.javascript.Scriptable;

/**
 * {@code Player}: the members of the Rules profile over Paper's API by the spike's member map. Text is plain
 * ({@code Component.text}, B1096 PR10); the host never parses or builds components.
 */
final class ScriptPlayer {
    private ScriptPlayer() {}

    /** {@code showTitle}'s default times in ticks, the game's own. */
    static final int FADE_IN = 10;
    static final int STAY = 70;
    static final int FADE_OUT = 20;

    private static final Map<String, GameMode> GAME_MODES = Map.of("survival", GameMode.SURVIVAL, "creative", GameMode.CREATIVE,
            "adventure", GameMode.ADVENTURE, "spectator", GameMode.SPECTATOR);

    static final ScriptType TYPE = ScriptType.extending("Player", ScriptEntity.TYPE)
            .live("isSneaking", Player.class, (api, p) -> p.isSneaking())
            .live("isCreative", Player.class, (api, p) -> p.getGameMode() == GameMode.CREATIVE)
            .live("inventory", Player.class, (api, p) -> api.inventory(p))
            .live("xpLevel", Player.class, (api, p) -> p.getLevel())
            .live("food", Player.class, (api, p) -> p.getFoodLevel())
            .live("saturation", Player.class, (api, p) -> (double) p.getSaturation())
            .method("give", 1, 2, Player.class, (api, p, args) -> {
                ScriptItems.Spec spec = ScriptItems.spec(args, 0);
                int count = ScriptValues.present(args, 1) ? Math.max(1, ScriptValues.whole(args, 1, "count")) : spec.count();
                give(p, spec.item(), count);
                return null;
            })
            .method("sendMessage", 1, 1, Player.class, (api, p, args) -> {
                p.sendMessage(Component.text(ScriptValues.string(args, 0, "text")));
                return null;
            })
            .method("addXp", 1, 1, Player.class, (api, p, args) -> {
                int points = ScriptValues.whole(args, 0, "points");
                if (points > 0) {
                    p.giveExp(points);
                } else if (points < 0) {
                    p.setExperienceLevelAndProgress((int) Math.max(0, (long) p.calculateTotalExperiencePoints() + points));
                }
                return null;
            })
            .method("addXpLevels", 1, 1, Player.class, (api, p, args) -> {
                int levels = ScriptValues.whole(args, 0, "levels");
                if (levels != 0) {
                    p.giveExpLevels(levels);
                }
                return null;
            })
            .method("setFood", 1, 2, Player.class, (api, p, args) -> {
                int level = Math.clamp(ScriptValues.whole(args, 0, "level"), 0, 20);
                double saturation = ScriptValues.present(args, 1) ? ScriptValues.number(args, 1, "saturation") : p.getSaturation();
                p.setFoodLevel(level);
                // Paper does not hold saturation under the food level (B1096 PR7); the host does, as Fabric's.
                p.setSaturation((float) Math.clamp(saturation, 0, level));
                return null;
            })
            .method("setGameMode", 1, 1, Player.class, (api, p, args) -> {
                String name = ScriptValues.string(args, 0, "mode");
                GameMode mode = GAME_MODES.get(name);
                if (mode == null) {
                    throw ScriptRuntime.typeError("unknown game mode '" + name + "'");
                }
                if (p.getGameMode() == mode) {
                    return false;
                }
                p.setGameMode(mode);
                return p.getGameMode() == mode;
            })
            .method("showTitle", 1, 2, Player.class, (api, p, args) -> {
                String title = ScriptValues.string(args, 0, "title");
                Scriptable options = ScriptValues.options(args, 1, "options");
                String subtitle = ScriptValues.stringMember(options, "subtitle", "");
                Title.Times times = Title.Times.times(Ticks.duration(ticks(options, "fadeIn", FADE_IN)),
                        Ticks.duration(ticks(options, "stay", STAY)), Ticks.duration(ticks(options, "fadeOut", FADE_OUT)));
                p.showTitle(Title.title(Component.text(title), Component.text(subtitle), times));
                return null;
            })
            .method("showActionBar", 1, 1, Player.class, (api, p, args) -> {
                p.sendActionBar(Component.text(ScriptValues.string(args, 0, "text")));
                return null;
            })
            .method("stat", 1, 1, Player.class, (api, p, args) -> p.getStatistic(statistic(args)))
            .method("addStat", 2, 2, Player.class, (api, p, args) -> {
                Statistic stat = statistic(args);
                double amount = ScriptValues.number(args, 1, "amount");
                long current = p.getStatistic(stat);
                long wanted = Math.max(0, Math.min(Integer.MAX_VALUE, current + (long) Math.max(-Integer.MAX_VALUE,
                        Math.min(Integer.MAX_VALUE, Math.floor(amount)))));
                int change = (int) (wanted - current);
                if (change > 0) {
                    p.incrementStatistic(stat, change);
                } else if (change < 0) {
                    p.decrementStatistic(stat, -change);
                }
                return p.getStatistic(stat);
            })
            .method("openDialog", 1, 1, Player.class, (api, p, args) -> {
                String text = ScriptValues.string(args, 0, "dialog id");
                NamespacedKey id = ScriptValues.id(text, "dialog id");
                Dialog dialog = RegistryAccess.registryAccess().getRegistry(RegistryKey.DIALOG).get(id);
                if (dialog == null) {
                    api.host().log().warn("openDialog: " + id + " is no dialog of this game");
                    return false;
                }
                p.showDialog(dialog);
                return true;
            });

    /**
     * A statistic by its id, one of the game's custom statistics such as {@code minecraft:jump}. A project's own
     * statistic has none on a Paper server (B1096 PR7): the id is then unknown, a {@code TypeError}.
     */
    private static Statistic statistic(Object[] args) {
        String text = ScriptValues.string(args, 0, "statistic id");
        Statistic stat = Registry.STATISTIC.get(ScriptValues.id(text, "statistic id"));
        if (stat == null || stat.getType() != Statistic.Type.UNTYPED) {
            throw ScriptRuntime.typeError("unknown statistic '" + text + "'");
        }
        return stat;
    }

    private static int ticks(Scriptable options, String name, int fallback) {
        double d = ScriptValues.numberMember(options, name, fallback);
        return (int) Math.max(0, Math.min(Integer.MAX_VALUE, Math.floor(d)));
    }

    /** Whole stacks into the inventory; what does not fit is dropped at the player's feet, as on Fabric. */
    private static void give(Player player, Material item, int count) {
        int left = count;
        int max = Math.max(1, item.getMaxStackSize());
        while (left > 0) {
            int amount = Math.min(left, max);
            left -= amount;
            for (ItemStack rest : player.getInventory().addItem(new ItemStack(item, amount)).values()) {
                player.getWorld().dropItem(player.getLocation(), rest);
            }
        }
    }
}
