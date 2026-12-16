package dev.mcsupermods.runtime.platform;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;
import net.minecraft.core.Registry;
import net.minecraft.resources.ResourceKey;
import net.neoforged.bus.api.Event;
import net.neoforged.bus.api.EventPriority;
import net.neoforged.bus.api.IEventBus;
import net.neoforged.fml.event.IModBusEvent;
import net.neoforged.neoforge.event.BlockEntityTypeAddBlocksEvent;
import net.neoforged.neoforge.event.BuildCreativeModeTabContentsEvent;
import net.neoforged.neoforge.event.entity.EntityAttributeCreationEvent;
import net.neoforged.neoforge.event.entity.RegisterSpawnPlacementsEvent;
import net.neoforged.neoforge.network.event.RegisterPayloadHandlersEvent;
import net.neoforged.neoforge.registries.RegisterEvent;

/**
 * NeoForge's mod bus for the seams (ADR 0159 D2, D3 as found by B1400, S3; B1408). Every mod bus listener is added once,
 * in the {@code @Mod} constructor ({@link #start}); a seam called later (in the registration pass, or from an event
 * subscription) queues its work here and the queue runs when NeoForge posts the event, which always comes after the
 * pass. So a seam keeps Fabric's shape, "register this now", whatever the loader's moment for it.
 *
 * <p>The pass itself runs at the first {@link RegisterEvent} (the registry is frozen in the constructor), followed by
 * the work queued for after it (the client's start); {@link #whenRegistering} runs work in the {@code RegisterEvent} of
 * one registry (NeoForge's own registries, such as the attachment types, take entries only there).
 */
public final class ModEvents {
    private ModEvents() {}

    private static IEventBus modBus;
    private static Runnable pass;
    private static boolean passed;
    private static final List<Runnable> AFTER_PASS = new ArrayList<>();
    private static final List<Pending<?>> REGISTERING = new ArrayList<>();
    private static final List<ResourceKey<?>> REGISTERED_KEYS = new ArrayList<>();

    private static final Queue<RegisterPayloadHandlersEvent> PAYLOADS = new Queue<>();
    private static final Queue<EntityAttributeCreationEvent> ATTRIBUTES = new Queue<>();
    private static final Queue<RegisterSpawnPlacementsEvent> SPAWN_PLACEMENTS = new Queue<>();
    private static final Queue<BuildCreativeModeTabContentsEvent> CREATIVE_TABS = new Queue<>();
    private static final Queue<BuildCreativeModeTabContentsEvent> CREATIVE_TAB_ORDER = new Queue<>();
    private static final Queue<BlockEntityTypeAddBlocksEvent> BLOCK_ENTITY_BLOCKS = new Queue<>();

    /** Work for one mod bus event, kept until (and run each time) the event is posted. */
    public static final class Queue<E extends Event & IModBusEvent> {
        private final List<Consumer<E>> work = new ArrayList<>();

        /** Adds {@code listener} for every later post of the event. */
        public synchronized void add(Consumer<E> listener) {
            work.add(listener);
        }

        /** Runs every listener on {@code event}, in the order they were added. */
        public void run(E event) {
            List<Consumer<E>> copy;
            synchronized (this) {
                copy = List.copyOf(work);
            }
            for (Consumer<E> listener : copy) {
                listener.accept(event);
            }
        }
    }

    private record Pending<T>(ResourceKey<? extends Registry<T>> registry, Runnable work) {}

    /** Called once by the {@code @Mod} constructor: the mod bus listeners of every common seam. */
    static void start(IEventBus bus) {
        modBus = bus;
        bus.addListener(RegisterEvent.class, ModEvents::registering);
        bus.addListener(RegisterPayloadHandlersEvent.class, PAYLOADS::run);
        bus.addListener(EntityAttributeCreationEvent.class, ATTRIBUTES::run);
        bus.addListener(RegisterSpawnPlacementsEvent.class, SPAWN_PLACEMENTS::run);
        bus.addListener(BuildCreativeModeTabContentsEvent.class, CREATIVE_TABS::run);
        bus.addListener(EventPriority.LOWEST, BuildCreativeModeTabContentsEvent.class, CREATIVE_TAB_ORDER::run);
        bus.addListener(BlockEntityTypeAddBlocksEvent.class, BLOCK_ENTITY_BLOCKS::run);
    }

    /** The runtime's mod bus (for a client seam that adds its own listeners in the constructor). */
    public static IEventBus modBus() {
        if (modBus == null) {
            throw new IllegalStateException("the NeoForge mod bus is not known before the @Mod constructor");
        }
        return modBus;
    }

    /** Keeps the registration pass for the first {@link RegisterEvent}. */
    static synchronized void pass(Runnable work) {
        if (pass != null || passed) {
            throw new IllegalStateException("the registration pass runs once");
        }
        pass = work;
    }

    /** Runs {@code work} right after the registration pass (at once when it has run). */
    public static synchronized void afterPass(Runnable work) {
        if (passed) {
            work.run();
        } else {
            AFTER_PASS.add(work);
        }
    }

    /** Whether the registration pass has run. */
    public static synchronized boolean passed() {
        return passed;
    }

    /**
     * Runs {@code work} in the {@link RegisterEvent} of {@code registry}; when that event has already been posted, at
     * once (a registry takes entries through the whole registration phase, B1400 S3), else when it comes.
     */
    public static synchronized <T> void whenRegistering(ResourceKey<? extends Registry<T>> registry, Runnable work) {
        if (REGISTERED_KEYS.contains(registry)) {
            work.run();
        } else {
            REGISTERING.add(new Pending<>(registry, work));
        }
    }

    private static void registering(RegisterEvent event) {
        List<Runnable> afterPass = List.of();
        synchronized (ModEvents.class) {
            if (!passed) {
                passed = true;
                Runnable work = pass;
                pass = null;
                if (work != null) {
                    work.run();
                }
                afterPass = List.copyOf(AFTER_PASS);
                AFTER_PASS.clear();
            }
        }
        for (Runnable work : afterPass) {
            work.run();
        }
        List<Runnable> now = new ArrayList<>();
        synchronized (ModEvents.class) {
            REGISTERED_KEYS.add(event.getRegistryKey());
            REGISTERING.removeIf(pending -> {
                if (pending.registry().equals(event.getRegistryKey())) {
                    now.add(pending.work());
                    return true;
                }
                return false;
            });
        }
        now.forEach(Runnable::run);
    }

    /** Payload types and their server handlers. */
    public static Queue<RegisterPayloadHandlersEvent> payloads() {
        return PAYLOADS;
    }

    /** Mob types' default attributes. */
    public static Queue<EntityAttributeCreationEvent> attributes() {
        return ATTRIBUTES;
    }

    /** Mob types' natural spawn placements. */
    public static Queue<RegisterSpawnPlacementsEvent> spawnPlacements() {
        return SPAWN_PLACEMENTS;
    }

    /** Creative tabs' contents, run each time a tab builds them. */
    public static Queue<BuildCreativeModeTabContentsEvent> creativeTabs() {
        return CREATIVE_TABS;
    }

    /** Creative tabs' orders, run after every addition (the lowest priority). */
    public static Queue<BuildCreativeModeTabContentsEvent> creativeTabOrder() {
        return CREATIVE_TAB_ORDER;
    }

    /** Blocks added to a block entity type's valid blocks. */
    public static Queue<BlockEntityTypeAddBlocksEvent> blockEntityBlocks() {
        return BLOCK_ENTITY_BLOCKS;
    }
}
