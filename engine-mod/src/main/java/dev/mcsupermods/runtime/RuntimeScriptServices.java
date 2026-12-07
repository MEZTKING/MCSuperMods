package dev.mcsupermods.runtime;

import com.google.gson.JsonElement;
import com.mojang.serialization.DataResult;
import com.mojang.serialization.JsonOps;
import dev.mcsupermods.runtime.controls.KeyBinds;
import dev.mcsupermods.runtime.dev.DevFiles;
import dev.mcsupermods.runtime.dev.DevMode;
import dev.mcsupermods.runtime.events.AnimationTarget;
import dev.mcsupermods.runtime.events.EventRunner;
import dev.mcsupermods.runtime.events.Motion;
import dev.mcsupermods.runtime.events.ParticleSpecs;
import dev.mcsupermods.runtime.events.TickLimiter;
import dev.mcsupermods.runtime.hud.HudServer;
import dev.mcsupermods.runtime.loader.EntityDefinition;
import dev.mcsupermods.runtime.loader.VehicleDefinition;
import dev.mcsupermods.runtime.registry.MsmMob;
import dev.mcsupermods.runtime.registry.container.MsmStorageBlockEntity;
import dev.mcsupermods.runtime.registry.display.BlockDisplays;
import dev.mcsupermods.runtime.registry.machine.MachineLayout;
import dev.mcsupermods.runtime.registry.machine.MsmMachineBlockEntity;
import dev.mcsupermods.runtime.registry.vehicle.MsmVehicle;
import dev.mcsupermods.runtime.registry.vehicle.VehicleEvents;
import dev.mcsupermods.runtime.scripting.ScriptServices;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import net.fabricmc.loader.api.FabricLoader;
import net.fabricmc.loader.api.ModContainer;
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
 * The runtime's {@link ScriptServices} (ADR 0142 D10 as amended, B1013): what {@code scripting/} reaches in the runtime,
 * each member the call it replaced, so scripts behave exactly as before the seam. Installed by {@link MsmRuntime} at
 * initialisation, before the script bridges register.
 */
public final class RuntimeScriptServices implements ScriptServices {
    /** Where dev mode's overlay scripts are named in messages. */
    private static final String DEV_OVERLAY_LABEL = "msm-dev/" + DevFiles.OVERLAY_FOLDER + "/msm";

    @Override
    public String modId() {
        return MsmRuntime.MOD_ID;
    }

    @Override
    public Logger log() {
        return MsmRuntime.LOGGER;
    }

    @Override
    public String runtimeVersion() {
        return FabricLoader.getInstance().getModContainer(MsmRuntime.MOD_ID)
                .map(m -> m.getMetadata().getVersion().getFriendlyString()).orElse("unknown");
    }

    /** The {@code msm/} folder of every mod container that has one, in mod id order. */
    @Override
    public List<ScriptRoot> scriptRoots() {
        List<ModContainer> mods = new ArrayList<>(FabricLoader.getInstance().getAllMods());
        mods.sort(Comparator.comparing(m -> m.getMetadata().getId()));
        List<ScriptRoot> roots = new ArrayList<>();
        for (ModContainer mod : mods) {
            Optional<Path> root = mod.findPath("msm");
            if (root.isPresent() && Files.isDirectory(root.get())) {
                roots.add(new ScriptRoot(mod.getMetadata().getId(), root.get(), "msm"));
            }
        }
        return List.copyOf(roots);
    }

    @Override
    public Optional<DevOverlay> devOverlay() {
        DevMode.State dev = DevMode.current();
        return dev == null ? Optional.empty()
                : Optional.of(new DevOverlay(dev.overlayMsm(), dev.info().namespaces(), DEV_OVERLAY_LABEL));
    }

    @Override
    public Optional<BlockState> parseState(String text) {
        return EventRunner.parseState(text);
    }

    @Override
    public DataResult<ParticleOptions> particle(ServerLevel level, JsonElement options) {
        DataResult<ParticleSpecs.Spec> parsed = ParticleSpecs.Spec.CODEC.parse(JsonOps.INSTANCE, options);
        if (parsed.isError()) {
            String message = "particle: " + parsed.error().map(DataResult.Error::message).orElse("");
            return DataResult.error(() -> message);
        }
        return decode(level, parsed.getOrThrow());
    }

    @Override
    public DataResult<ParticleOptions> particle(ServerLevel level, Identifier type) {
        return decode(level, ParticleSpecs.Spec.of(type));
    }

    private static DataResult<ParticleOptions> decode(ServerLevel level, ParticleSpecs.Spec spec) {
        DataResult<ParticleOptions> decoded = ParticleSpecs.decode(spec, level.registryAccess());
        if (decoded.isError()) {
            String message = "particle " + spec.describe() + ": " + decoded.error().map(DataResult.Error::message).orElse("");
            return DataResult.error(() -> message);
        }
        return decoded;
    }

    @Override
    public int maxParticleCount() {
        return ParticleSpecs.MAX_COUNT;
    }

    @Override
    public void sendParticles(ServerLevel level, ParticleOptions particle, Vec3 at, int count, double spread, double speed,
            Optional<Vec3> motion, boolean force) {
        ParticleSpecs.send(level, particle, at, count, spread, speed, motion, force);
    }

    @Override
    public void setVelocity(Entity entity, double x, double y, double z) {
        Motion.set(entity, x, y, z);
    }

    @Override
    public void addVelocity(Entity entity, double x, double y, double z) {
        Motion.add(entity, x, y, z);
    }

    @Override
    public void playAnimation(Entity entity, String controller, String name) {
        if (entity instanceof AnimationTarget target) {
            target.playAnimation(controller == null ? EntityDefinition.TRIGGERED_CONTROLLER : controller, name);
        }
    }

    @Override
    public boolean allowTick(ServerLevel level) {
        return TickLimiter.tryFire(level);
    }

    @Override
    public Optional<String> variant(Entity entity) {
        return entity instanceof MsmMob mob ? mob.driver().variants().id() : Optional.empty();
    }

    @Override
    public boolean setVariant(Entity entity, String id) {
        return EventRunner.setVariant(entity, id);
    }

    @Override
    public boolean playBlockAnimation(ServerLevel level, BlockPos pos, String name) {
        return BlockDisplays.playAnimation(level, pos, name);
    }

    /** A machine's inputs, fuel and outputs by its {@link MachineLayout}; every slot of a container is storage. */
    @Override
    public Optional<String> slotRole(BlockEntity entity, int slot) {
        if (entity instanceof MsmMachineBlockEntity machine) {
            MachineLayout layout = machine.layout();
            return layout.isInput(slot) ? Optional.of("input")
                    : slot == layout.fuelSlot() ? Optional.of("fuel")
                    : layout.isOutput(slot) ? Optional.of("output")
                    : Optional.empty();
        }
        return entity instanceof MsmStorageBlockEntity ? Optional.of("storage") : Optional.empty();
    }

    @Override
    public boolean showHud(ServerPlayer player, Identifier id) {
        return HudServer.show(player, id);
    }

    @Override
    public boolean hideHud(ServerPlayer player, Identifier id) {
        return HudServer.hide(player, id);
    }

    @Override
    public boolean setHud(ServerPlayer player, Identifier id, double value) {
        return HudServer.set(player, id, value);
    }

    @Override
    public boolean setHud(ServerPlayer player, Identifier id, String value) {
        return HudServer.set(player, id, value);
    }

    /**
     * Adds a {@link KeyBinds.KeyListener} reporting only the project's key binds (the runtime's own vehicle keys have no key
     * bind definition) and a {@link VehicleEvents.Listener} giving the fired weapon by its id.
     */
    @Override
    public void listen(Listener listener) {
        KeyBinds.addListener(new KeyBinds.KeyListener() {
            @Override
            public void pressed(ServerPlayer player, Identifier key) {
                if (KeyBinds.definition(key).isPresent()) {
                    listener.keyPressed(player, key);
                }
            }

            @Override
            public void released(ServerPlayer player, Identifier key) {
                if (KeyBinds.definition(key).isPresent()) {
                    listener.keyReleased(player, key);
                }
            }
        });
        VehicleEvents.addListener(new VehicleEvents.Listener() {
            @Override
            public void mounted(ServerLevel level, MsmVehicle vehicle, Player player) {
                listener.vehicleMounted(level, vehicle, player);
            }

            @Override
            public void dismounted(ServerLevel level, MsmVehicle vehicle, Player player) {
                listener.vehicleDismounted(level, vehicle, player);
            }

            @Override
            public void fired(ServerLevel level, MsmVehicle vehicle, int index, Player shooter) {
                listener.vehicleFired(level, vehicle, vehicle.definition().weapons().get(index).id(), shooter);
            }

            @Override
            public void destroyed(ServerLevel level, MsmVehicle vehicle, Player player) {
                listener.vehicleDestroyed(level, vehicle, player);
            }
        });
    }

    @Override
    public Optional<Vehicle> vehicle(Entity entity) {
        return entity instanceof MsmVehicle vehicle ? Optional.of(new RuntimeVehicle(vehicle)) : Optional.empty();
    }

    /** A {@link MsmVehicle} as the script API's {@code Vehicle}. */
    private record RuntimeVehicle(MsmVehicle vehicle) implements Vehicle {
        @Override
        public int fuel() {
            return vehicle.fuel().fuel();
        }

        @Override
        public void setFuel(int ticks) {
            vehicle.fuel().setFuel(ticks);
        }

        @Override
        public float damageTaken() {
            return vehicle.getDamage();
        }

        @Override
        public void setDamageTaken(float amount) {
            if (amount >= vehicle.health().max() && vehicle.level() instanceof ServerLevel level) {
                vehicle.setDamage(vehicle.health().max());
                vehicle.health().destroy(level, level.damageSources().generic(), true);
            } else {
                vehicle.setDamage(amount);
            }
        }

        @Override
        public List<String> weapons() {
            return vehicle.definition().weapons().stream().map(VehicleDefinition.Weapon::id).toList();
        }

        @Override
        public int ammo(int index) {
            return vehicle.weapons().ammo(index);
        }

        @Override
        public void setAmmo(int index, int rounds) {
            vehicle.weapons().setAmmo(index, rounds);
        }

        @Override
        public Player driver() {
            return vehicle.driver();
        }
    }
}
