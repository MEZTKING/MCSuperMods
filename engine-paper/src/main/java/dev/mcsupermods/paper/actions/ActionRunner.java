package dev.mcsupermods.paper.actions;

import com.google.gson.JsonObject;
import dev.mcsupermods.paper.actions.EventAction.Target;
import dev.mcsupermods.paper.bootstrap.MsmLog;
import dev.mcsupermods.paper.commands.FunctionLine;
import dev.mcsupermods.paper.scripts.ParticleOptions;
import dev.mcsupermods.paper.scripts.ScriptHost;
import io.papermc.paper.dialog.Dialog;
import io.papermc.paper.registry.RegistryAccess;
import io.papermc.paper.registry.RegistryKey;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ThreadLocalRandom;
import java.util.function.Supplier;
import org.bukkit.Bukkit;
import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.Particle;
import org.bukkit.Registry;
import org.bukkit.SoundCategory;
import org.bukkit.block.data.BlockData;
import org.bukkit.command.CommandException;
import org.bukkit.damage.DamageSource;
import org.bukkit.damage.DamageType;
import org.bukkit.entity.Entity;
import org.bukkit.entity.LivingEntity;
import org.bukkit.entity.Player;
import org.bukkit.inventory.ItemStack;
import org.bukkit.potion.PotionEffect;
import org.bukkit.potion.PotionEffectType;
import org.bukkit.util.Vector;

/**
 * Runs the actions of a project command's event on a Paper server (ADR 0144 D5), each as the Fabric runtime's
 * {@code EventRunner} runs it, over Paper's API:
 *
 * <ul>
 *   <li>{@code self} is the entity that ran the command: the player, else the entity; {@code other} is that entity too,
 *       when it lives. From the console and a command block there is neither, so the six actions on an entity
 *       ({@code give_item}, {@code heal}, {@code damage}, {@code launch}, {@code apply_effect}, {@code open_dialog}) do
 *       nothing and the other six act at the source's place (B1096 PR9).</li>
 *   <li>{@code run_function} is handed to the server from the console, never a made-up sender (B1096 PR11):
 *       {@code execute in <dimension> positioned <the source's place> rotated <the entity's look> as <uuid> run function
 *       <id>}; when no entity ran the command, {@code rotated 0 0} and no {@code as}. It is the Fabric runtime's source
 *       (the source's place, not the entity's, when the two differ). Inside the running command the server carries it
 *       out once that command returns (B1096 PR4).</li>
 *   <li>{@code run_script} calls the script host's handler with the command's arguments.</li>
 * </ul>
 *
 * An id the server does not know (an item, an effect, a particle, a dialog), a block state it cannot read and an action
 * that fails are one error line each, once per server run; the actions after it still run.
 */
public final class ActionRunner {
    /** The largest speed {@code launch} gives per axis, in blocks a tick, the Fabric runtime's. */
    public static final double MOTION_LIMIT = 10.0;

    private final MsmLog log;
    private final Supplier<ScriptHost> scripts;

    /** {@code scripts} answers the plugin's script host, or null while it has none. */
    public ActionRunner(MsmLog log, Supplier<ScriptHost> scripts) {
        this.log = log;
        this.scripts = scripts;
    }

    /** Runs {@code actions} in order for the command {@code owner} (its id, for the log). */
    public void run(String owner, List<EventAction> actions, ActionSource source) {
        for (EventAction action : actions) {
            try {
                one(owner, action, source);
            } catch (RuntimeException e) {
                log.error(owner + ": " + action.type() + " failed: " + MsmLog.words(e));
            }
        }
    }

    private void one(String owner, EventAction action, ActionSource source) {
        switch (action) {
            case EventAction.GiveItem a -> giveItem(owner, a, source);
            case EventAction.Heal a -> heal(a, source);
            case EventAction.Damage a -> damage(a, source);
            case EventAction.Launch a -> launch(a, source);
            case EventAction.ApplyEffect a -> applyEffect(owner, a, source);
            case EventAction.RunFunction a -> runFunction(owner, a, source);
            case EventAction.RunScript a -> runScript(owner, a, source);
            case EventAction.OpenDialog a -> openDialog(owner, a, source);
            case EventAction.PlaySound a -> playSound(a, source);
            case EventAction.SpawnParticle a -> spawnParticle(owner, a, source);
            case EventAction.Explode a -> explode(a, source);
            case EventAction.SetBlockState a -> setBlockState(owner, a, source);
        }
    }

    /** The living entity an action with a target affects: the player, else the entity when it lives; or the other. */
    private static LivingEntity living(Target target, ActionSource source) {
        return switch (target) {
            case SELF -> source.self() instanceof LivingEntity living ? living : null;
            case OTHER -> source.other();
        };
    }

    /** The entity an action with a target moves or shows something to: the player, else the entity; or the other. */
    private static Entity entity(Target target, ActionSource source) {
        return switch (target) {
            case SELF -> source.self();
            case OTHER -> source.other();
        };
    }

    /** Alive as the script host reads it (B1096 PR14): in the world and not dead. */
    private static boolean alive(Entity entity) {
        return entity.isValid() && !entity.isDead();
    }

    private void giveItem(String owner, EventAction.GiveItem a, ActionSource source) {
        Player player = source.player();
        if (player == null) {
            return;
        }
        Material item = Registry.MATERIAL.get(a.item());
        if (item == null || !item.isItem() || item.isAir()) {
            log.error(owner + ": unknown item " + a.item());
            return;
        }
        // Whole stacks into the inventory; what does not fit is dropped at the player, as on Fabric.
        int max = Math.max(1, item.getMaxStackSize());
        for (int left = a.count(); left > 0; left -= max) {
            for (ItemStack rest : player.getInventory().addItem(new ItemStack(item, Math.min(left, max))).values()) {
                player.getWorld().dropItem(player.getLocation(), rest);
            }
        }
    }

    private static void heal(EventAction.Heal a, ActionSource source) {
        LivingEntity target = living(a.target(), source);
        if (target != null && a.amount() > 0 && alive(target)) {
            target.heal(a.amount());
        }
    }

    /** Magic damage, as poison and instant damage deal. */
    private static void damage(EventAction.Damage a, ActionSource source) {
        LivingEntity target = living(a.target(), source);
        if (target != null && a.amount() > 0 && alive(target)) {
            target.damage(a.amount(), DamageSource.builder(DamageType.MAGIC).build());
        }
    }

    private static void launch(EventAction.Launch a, ActionSource source) {
        Entity target = entity(a.target(), source);
        if (target == null) {
            return;
        }
        Vector look = target.getLocation().getDirection();
        Vector direction = switch (a.direction()) {
            case LOOK -> look;
            case HORIZONTAL -> {
                Vector flat = new Vector(look.getX(), 0, look.getZ());
                yield flat.lengthSquared() < 1.0E-6 ? new Vector() : flat.normalize();
            }
            case UP -> new Vector(0, 1, 0);
        };
        Vector push = direction.multiply(a.strength()).add(new Vector(0, a.up(), 0));
        if (a.add()) {
            push.add(target.getVelocity());
        }
        target.setVelocity(new Vector(limit(push.getX()), limit(push.getY()), limit(push.getZ())));
    }

    /** A speed held to {@link #MOTION_LIMIT} either way; a value that is no number is 0. */
    static double limit(double value) {
        return Double.isFinite(value) ? Math.max(-MOTION_LIMIT, Math.min(MOTION_LIMIT, value)) : 0.0;
    }

    private void applyEffect(String owner, EventAction.ApplyEffect a, ActionSource source) {
        PotionEffectType effect = RegistryAccess.registryAccess().getRegistry(RegistryKey.MOB_EFFECT).get(a.effect());
        if (effect == null) {
            log.error(owner + ": unknown mob effect " + a.effect());
            return;
        }
        LivingEntity target = living(a.target(), source);
        if (target != null) {
            // Not ambient, with particles and its icon, as the game's own effects and the Fabric runtime's.
            target.addPotionEffect(new PotionEffect(effect, a.ticks(), a.amplifier(), false, true, true));
        }
    }

    private void runFunction(String owner, EventAction.RunFunction a, ActionSource source) {
        Location at = source.origin();
        Entity as = source.self();
        Location look = as == null ? null : as.getLocation();
        String line = FunctionLine.of(new FunctionLine.Source(source.world().getKey().asString(), at.getX(), at.getY(), at.getZ(),
                look == null ? 0 : look.getYaw(), look == null ? 0 : look.getPitch(), as == null ? null : as.getUniqueId()),
                a.function().asString(), Map.of());
        try {
            if (!Bukkit.dispatchCommand(Bukkit.getConsoleSender(), line)) {
                log.error(owner + ": run_function could not run " + a.function() + " (" + line + ")");
            }
        } catch (CommandException e) {
            log.error(owner + ": run_function could not run " + a.function() + ": " + MsmLog.words(e.getCause() == null ? e : e.getCause()));
        }
    }

    private void runScript(String owner, EventAction.RunScript a, ActionSource source) {
        ScriptHost host = scripts.get();
        if (host == null || host.stopping()) {
            log.error(owner + ": run_script handler " + a.handler() + " is not defined (this plugin runs no rule scripts)");
            return;
        }
        JsonObject args = source.args();
        host.runAction(owner, a.handler().asString(), new ScriptHost.ActionContext(source.world(), source.origin(), null, source.player(), args));
    }

    /** Only a player sees a dialog: any other target, or none, does nothing. */
    private void openDialog(String owner, EventAction.OpenDialog a, ActionSource source) {
        if (!(entity(a.target(), source) instanceof Player player)) {
            return;
        }
        Dialog dialog = RegistryAccess.registryAccess().getRegistry(RegistryKey.DIALOG).get(a.dialog());
        if (dialog == null) {
            log.error(owner + ": open_dialog: " + a.dialog() + " is no dialog of this game");
            return;
        }
        player.showDialog(dialog);
    }

    /**
     * At the source's place, in the blocks category, or the neutral one when a mob or another entity that is no player
     * ran the command, as on Fabric. The sound is named, not looked up: a resource pack's own sound plays too, and a
     * name no client knows plays nothing.
     */
    private static void playSound(EventAction.PlaySound a, ActionSource source) {
        SoundCategory category = source.entity() != null ? SoundCategory.NEUTRAL : SoundCategory.BLOCKS;
        source.world().playSound(source.origin(), a.sound().asString(), category, a.volume(), a.pitch());
    }

    private void spawnParticle(String owner, EventAction.SpawnParticle a, ActionSource source) {
        Particle particle = Registry.PARTICLE_TYPE.get(a.particle());
        if (particle == null) {
            log.error(owner + ": spawn_particle: unknown particle type " + a.particle());
            return;
        }
        Object data;
        try {
            data = ParticleOptions.data(particle, a.particle().asString(), a.options() == null ? new JsonObject() : a.options(),
                    "a Paper server");
        } catch (ParticleOptions.Unreadable e) {
            log.error(owner + ": spawn_particle: " + e.getMessage());
            return;
        }
        Location at = source.origin();
        if (a.motion() == null) {
            source.world().spawnParticle(particle, at, a.count(), a.spread(), a.spread(), a.spread(), a.speed(), data, a.force());
            return;
        }
        // An exact velocity: one particle a packet, placed by the server. With a count of 0 the client gives the
        // particle its offsets times its speed as its motion, here the motion times 1.
        Vector m = a.motion();
        ThreadLocalRandom random = ThreadLocalRandom.current();
        for (int n = 0; n < a.count(); n++) {
            Location one = at.clone().add(spread(random, a.spread()), spread(random, a.spread()), spread(random, a.spread()));
            source.world().spawnParticle(particle, one, 0, m.getX(), m.getY(), m.getZ(), 1.0, data, a.force());
        }
    }

    private static double spread(ThreadLocalRandom random, double spread) {
        return spread > 0 ? random.nextGaussian() * spread : 0;
    }

    /**
     * At the source's place or, with {@code at: other}, at the other entity (nothing without one). A player who ran the
     * command is the explosion's cause and is hurt by it as anyone near; another entity is its cause and is spared, as
     * the Fabric runtime's direct source is.
     */
    private static void explode(EventAction.Explode a, ActionSource source) {
        Location at;
        if (a.atOther()) {
            if (source.other() == null) {
                return;
            }
            at = source.other().getLocation();
        } else {
            at = source.origin();
        }
        if (source.self() == null) {
            source.world().createExplosion(at, a.power(), a.fire(), a.breaksBlocks());
        } else {
            source.world().createExplosion(source.self(), at, a.power(), a.fire(), a.breaksBlocks(), source.entity() != null);
        }
    }

    private void setBlockState(String owner, EventAction.SetBlockState a, ActionSource source) {
        BlockData data;
        try {
            data = Bukkit.createBlockData(a.state());
        } catch (IllegalArgumentException e) {
            log.error(owner + ": invalid block state '" + a.state() + "'");
            return;
        }
        source.base().getRelative(a.dx(), a.dy(), a.dz()).setBlockData(data, true);
    }
}
