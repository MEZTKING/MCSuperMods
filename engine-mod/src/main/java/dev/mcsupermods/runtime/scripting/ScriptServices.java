package dev.mcsupermods.runtime.scripting;

import com.google.gson.JsonElement;
import com.mojang.serialization.DataResult;
import java.nio.file.Path;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import net.minecraft.core.BlockPos;
import net.minecraft.core.particles.ParticleOptions;
import net.minecraft.resources.Identifier;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.phys.Vec3;
import org.slf4j.Logger;

/**
 * Everything {@code scripting/} needs from the mod it runs in (ADR 0142 D10 as amended after the spike B1000, CS21; B1013):
 * the mod's identity and logger, where its scripts are, the few game services the script API shares with the event
 * actions (block states, particles, motion, animations, the tick limiter), HUD elements, key and vehicle events and
 * vehicles. {@code scripting/} names no class of the runtime outside itself: the runtime installs its implementation
 * ({@code RuntimeScriptServices}) at initialisation, before {@code ScriptBridges.register()}, and an ejected Java project
 * installs its own generated one (its mod id and logger, its own resources, no dev mode, no HUD elements, key binds or
 * vehicles until those are ejected too). Not a version seam: the same code serves every Minecraft version.
 *
 * <p>Installed once per game, from the main thread, before any script runs; {@link #get()} then never changes.
 */
public interface ScriptServices {
    // ---- the mod ----------------------------------------------------------------------------------------------

    /** The mod id that prefixes log lines and names the {@code script_data} attachment ({@code msm_runtime} in the runtime). */
    String modId();

    /** The logger of script lines, load errors and handler errors. */
    Logger log();

    /** {@code msm.runtime.version}: the version scripts see. */
    String runtimeVersion();

    // ---- where scripts are --------------------------------------------------------------------------------------

    /**
     * The folders scripts load from, in load order (mod id order in the runtime): each holds {@code <namespace>/script/**.js}.
     * The runtime lists the {@code msm/} folder of every mod that has one; an ejected project only its own.
     */
    List<ScriptRoot> scriptRoots();

    /**
     * The dev mode overlay (ADR 0084 D6) of the running server, or empty (always empty in an ejected project and on a
     * dedicated server). Read when scripts load.
     */
    Optional<DevOverlay> devOverlay();

    // ---- the world --------------------------------------------------------------------------------------------

    /** A block state string as the {@code set_block_state} action reads it ({@code world.setBlock}), or empty. */
    Optional<BlockState> parseState(String text);

    /**
     * A particle given as a vanilla options object ({@code world.spawnParticle}, Script API 1.3), decoded as a
     * {@code spawn_particle} action's object is; an error's message is the whole {@code TypeError} text.
     */
    DataResult<ParticleOptions> particle(ServerLevel level, JsonElement options);

    /** A particle type given by its id, without options; an error's message is the whole {@code TypeError} text. */
    DataResult<ParticleOptions> particle(ServerLevel level, Identifier type);

    /** The most particles one call with {@code motion} sends (the {@code spawn_particle} action's cap). */
    int maxParticleCount();

    /** Sends particles to the players near {@code at}, as the {@code spawn_particle} action does. */
    void sendParticles(ServerLevel level, ParticleOptions particle, Vec3 at, int count, double spread, double speed,
            Optional<Vec3> motion, boolean force);

    /** Replaces an entity's velocity so the game moves it smoothly and tells its clients, as the {@code launch} action does. */
    void setVelocity(Entity entity, double x, double y, double z);

    /** Adds to an entity's velocity, as {@link #setVelocity}. */
    void addVelocity(Entity entity, double x, double y, double z);

    /**
     * Plays an animation on an entity that has one (a project mob), as the {@code play_animation} action does; nothing on
     * other entities. A null {@code controller} is the default triggered controller.
     */
    void playAnimation(Entity entity, String controller, String name);

    /** The shared tick limiter (ADR 0061 D4): whether one more tick handler may run in {@code level} this tick. */
    boolean allowTick(ServerLevel level);

    // ---- variants, block displays and slots (Script API 1.9, ADR 0142 D12) -------------------------------------

    /**
     * The id of the variant of a project mob with {@code msm:variants} ({@code Entity.variant}), or empty for any other
     * entity.
     */
    Optional<String> variant(Entity entity);

    /**
     * Changes a project mob to its variant {@code id}, or to one picked at random by weight when {@code id} is null, with
     * the variant's texture, model and size, as the {@code set_variant} action does ({@code Entity.setVariant}). False,
     * changing nothing, for an entity without {@code msm:variants} or an id none of its variants has.
     */
    boolean setVariant(Entity entity, String id);

    /**
     * Plays the animation {@code name} of the display model of the block at {@code pos} once for the players tracking it,
     * as the {@code play_block_animation} action does ({@code World.playBlockAnimation}). False, sending nothing, for a
     * block without a display model or a name that is empty or too long.
     */
    boolean playBlockAnimation(ServerLevel level, BlockPos pos, String name);

    /**
     * What slot {@code slot} of one of the mod's own block entities is for ({@code Container.role}): {@code "storage"},
     * {@code "input"}, {@code "fuel"} or {@code "output"}; empty for a block entity that is not the mod's own, which
     * {@code scripting/} then answers by vanilla's slots.
     */
    Optional<String> slotRole(BlockEntity entity, int slot);

    // ---- HUD elements (Script API 1.5) ------------------------------------------------------------------------

    /** Shows a HUD element to a player; false when the game has no such element. */
    boolean showHud(ServerPlayer player, Identifier id);

    /** Hides a HUD element from a player; false when the game has no such element. */
    boolean hideHud(ServerPlayer player, Identifier id);

    /** Sets a number HUD value; false when the game has no such element or it shows no number. */
    boolean setHud(ServerPlayer player, Identifier id, double value);

    /** Sets a text HUD value; false when the game has no such element or it shows no text. */
    boolean setHud(ServerPlayer player, Identifier id, String value);

    // ---- key and vehicle events (Script API 1.5) --------------------------------------------------------------

    /** Adds the listener of the project's key bind and vehicle events; called once, from {@code ScriptBridges.register()}. */
    void listen(Listener listener);

    // ---- vehicles (Script API 1.5) ----------------------------------------------------------------------------

    /** The project vehicle an entity is ({@code msm:vehicle}), or empty. */
    Optional<Vehicle> vehicle(Entity entity);

    /** Where a mod's scripts are: {@code folder} holds {@code <namespace>/script/**.js}, named {@code label} in messages. */
    record ScriptRoot(String modId, Path folder, String label) {}

    /**
     * The dev mode overlay: {@code folder} holds {@code <namespace>/script/**.js} of the session's {@code namespaces},
     * named {@code label} in messages.
     */
    record DevOverlay(Path folder, List<String> namespaces, String label) {
        public DevOverlay {
            namespaces = List.copyOf(namespaces);
        }
    }

    /** The events the runtime's own listeners report: a project key bind's press and release, and the vehicle events. */
    interface Listener {
        /** A project key bind's press fired (after its {@code when}, cooldown and {@code msm:on_press}). */
        void keyPressed(ServerPlayer player, Identifier key);

        /** A project key bind was released (after {@code msm:on_release}). */
        void keyReleased(ServerPlayer player, Identifier key);

        /** {@code player} got into {@code vehicle}. */
        void vehicleMounted(ServerLevel level, Entity vehicle, Player player);

        /** {@code player} got out of {@code vehicle} (also when ejected because the vehicle is destroyed). */
        void vehicleDismounted(ServerLevel level, Entity vehicle, Player player);

        /** The weapon {@code weapon} (its id) of {@code vehicle} fired one shot for {@code shooter}. */
        void vehicleFired(ServerLevel level, Entity vehicle, String weapon, Player shooter);

        /** {@code vehicle} is being destroyed, by {@code player} or null, its passengers still seated. */
        void vehicleDestroyed(ServerLevel level, Entity vehicle, Player player);
    }

    /** A project vehicle as Script API 1.5's {@code Vehicle} sees it. */
    interface Vehicle {
        /** Ticks of driving left. */
        int fuel();

        /** Sets the ticks of driving left, clamped to 0 to the tank's capacity. */
        void setFuel(int ticks);

        /** Vanilla's vehicle damage counter. */
        float damageTaken();

        /**
         * Sets the damage counter ({@code amount} at least 0); at or above the vehicle's health it destroys the vehicle as
         * damage would.
         */
        void setDamageTaken(float amount);

        /** The ids of the vehicle's weapons, by index. */
        List<String> weapons();

        /** Rounds left of weapon {@code index}. */
        int ammo(int index);

        /** Sets the rounds of weapon {@code index}, clamped to 0 to its capacity. */
        void setAmmo(int index, int rounds);

        /** The player in the first seat, or null. */
        Player driver();
    }

    /** Installs the services; once, before any script code runs. */
    static void install(ScriptServices services) {
        ScriptServicesHolder.install(Objects.requireNonNull(services, "services"));
    }

    /** The installed services; an {@link IllegalStateException} before {@link #install}. */
    static ScriptServices get() {
        return ScriptServicesHolder.get();
    }
}
