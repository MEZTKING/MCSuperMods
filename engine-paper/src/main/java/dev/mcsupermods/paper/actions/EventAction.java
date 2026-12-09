package dev.mcsupermods.paper.actions;

import com.google.gson.JsonObject;
import java.util.Locale;
import org.bukkit.NamespacedKey;
import org.bukkit.util.Vector;

/**
 * One action of a project command's event on a Paper server (ADR 0144 D5): the twelve kinds the Rules compiler writes
 * for the command trigger, each with the fields, defaults and limits of the Fabric runtime's {@code Action}
 * ({@code action.mcdoc}). {@link ActionReader} reads them from the index; {@link ActionRunner} runs them.
 */
public sealed interface EventAction {
    /** The action's {@code type}, as the definition writes it. */
    String type();

    /**
     * Who an action affects: on a command, {@code self} and {@code other} both mean the entity that ran it, as on the
     * Fabric runtime (the source entity is the event's self and, when it lives, its other).
     */
    enum Target {
        SELF, OTHER;

        String serialName() {
            return name().toLowerCase(Locale.ROOT);
        }
    }

    /** Where a {@code launch} pushes: where the target looks, the same flattened, or straight up. */
    enum Direction {
        LOOK, HORIZONTAL, UP;

        String serialName() {
            return name().toLowerCase(Locale.ROOT);
        }
    }

    /** Gives the player an item; nothing without a player. */
    record GiveItem(NamespacedKey item, int count) implements EventAction {
        @Override
        public String type() {
            return "give_item";
        }
    }

    /** Heals the target by {@code amount} half hearts; nothing without a living target. */
    record Heal(float amount, Target target) implements EventAction {
        @Override
        public String type() {
            return "heal";
        }
    }

    /** Hurts the target with magic damage, {@code amount} half hearts; nothing without a living target. */
    record Damage(float amount, Target target) implements EventAction {
        @Override
        public String type() {
            return "damage";
        }
    }

    /**
     * Pushes the target: {@code strength} blocks a tick along {@code direction} plus {@code up} blocks a tick upwards;
     * {@code add} adds to its motion instead of replacing it. Nothing without an entity.
     */
    record Launch(float strength, Direction direction, float up, boolean add, Target target) implements EventAction {
        @Override
        public String type() {
            return "launch";
        }
    }

    /** Gives a mob effect for {@code seconds} at level {@code amplifier + 1}; nothing without a living target. */
    record ApplyEffect(NamespacedKey effect, float seconds, int amplifier, Target target) implements EventAction {
        /** The length in ticks: 20 a second, rounded. */
        public int ticks() {
            return Math.round(seconds * 20);
        }

        @Override
        public String type() {
            return "apply_effect";
        }
    }

    /** Runs a data pack function at the source's place, as the entity that ran the command when there is one. */
    record RunFunction(NamespacedKey function) implements EventAction {
        @Override
        public String type() {
            return "run_function";
        }
    }

    /** Calls the script handler {@code msm.actions.define(handler, fn)} defined. */
    record RunScript(NamespacedKey handler) implements EventAction {
        @Override
        public String type() {
            return "run_script";
        }
    }

    /** Opens a dialog for the target when it is a player. */
    record OpenDialog(NamespacedKey dialog, Target target) implements EventAction {
        @Override
        public String type() {
            return "open_dialog";
        }
    }

    /** Plays a sound at the source's place. */
    record PlaySound(NamespacedKey sound, float volume, float pitch) implements EventAction {
        @Override
        public String type() {
            return "play_sound";
        }
    }

    /**
     * Particles at the source's place: {@code particle} the type's id, {@code options} the vanilla options object when
     * the definition wrote one (else null), {@code motion} the exact velocity of each particle (else null).
     */
    record SpawnParticle(NamespacedKey particle, JsonObject options, int count, float spread, float speed, Vector motion,
            boolean force) implements EventAction {
        public SpawnParticle {
            options = options == null ? null : options.deepCopy();
            motion = motion == null ? null : motion.clone();
        }

        @Override
        public String type() {
            return "spawn_particle";
        }
    }

    /** An explosion at the source's place, or at the other entity with {@code atOther} (nothing without one). */
    record Explode(float power, boolean fire, boolean breaksBlocks, boolean atOther) implements EventAction {
        @Override
        public String type() {
            return "explode";
        }
    }

    /** Places a block state at an offset from the block the source is in. */
    record SetBlockState(String state, int dx, int dy, int dz) implements EventAction {
        @Override
        public String type() {
            return "set_block_state";
        }
    }
}
