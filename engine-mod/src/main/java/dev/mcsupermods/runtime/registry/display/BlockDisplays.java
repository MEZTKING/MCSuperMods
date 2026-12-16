package dev.mcsupermods.runtime.registry.display;

import dev.mcsupermods.runtime.MsmRuntime;
import dev.mcsupermods.runtime.components.BlockComponents;
import dev.mcsupermods.runtime.components.ClientComponents;
import dev.mcsupermods.runtime.loader.BlockDefinition;
import dev.mcsupermods.runtime.loader.BlockType;
import dev.mcsupermods.runtime.loader.LoadReport;
import dev.mcsupermods.runtime.loader.RawDefinition;
import dev.mcsupermods.runtime.registry.types.DrivenBlock;
import dev.mcsupermods.runtime.registry.container.BlockEntityHooks;
import dev.mcsupermods.runtime.registry.container.MsmContainerBlock;
import dev.mcsupermods.runtime.registry.container.MsmDoubleChestBlock;
import dev.mcsupermods.runtime.registry.screen.MsmScreens;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.IdentityHashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import net.fabricmc.fabric.api.networking.v1.PayloadTypeRegistry;
import net.fabricmc.fabric.api.networking.v1.PlayerLookup;
import net.fabricmc.fabric.api.networking.v1.ServerPlayNetworking;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Registry;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.entity.BlockEntityType;
import net.minecraft.world.level.block.state.BlockState;

/**
 * Block displays, the server half (ADR 0142 D4 as amended after B1000 CS7 to CS9): which blocks show what, the block
 * entities of display-only blocks, the load-time checks, and {@link #playAnimation} with its clientbound payload
 * {@code msm_runtime:block_anim_v1} ({@link BlockAnimPayload}).
 *
 * <ul>
 *   <li>A block with {@code msm:container} or {@code msm:machine} shows the items of its slots: its own block entity
 *       ({@code MsmStorageBlockEntity}, {@code MsmMachineBlockEntity}) sends the shown slots, and only those, in its update
 *       tag ({@link DisplaySync}).</li>
 *   <li>A block with a {@code model} and neither gets a plain {@link MsmDisplayBlockEntity} with the block's id
 *       ({@link #registerOwnEntity}, from {@code BlockEntityHooks}); its {@code items}, which have no slots to show, are
 *       left out with a warning.</li>
 *   <li>An item whose {@code slot} is past the block's slots is left out with a warning; so is a whole display on a double
 *       chest (vanilla's chest renderer draws it), and the items of a per-player chest (its own slots stay empty).</li>
 * </ul>
 *
 * <p>The client ({@code client.blockentity.BlockEntityClient}) registers one renderer per {@link #entries() entry}.
 */
public final class BlockDisplays {
    private BlockDisplays() {}

    /**
     * One display block.
     *
     * @param blockId the block's id
     * @param block   the block
     * @param type    the block entity type the renderer draws (the container's, the machine's or the display's own)
     * @param display the component as written
     * @param items   the items that are shown: those whose slot the block has, in the written order
     */
    public record Entry(Identifier blockId, Block block, BlockEntityType<?> type, ClientComponents.Display display,
            List<ClientComponents.DisplayItem> items) {
        public Entry {
            items = List.copyOf(items);
        }

        /** The shown slots, without repeats, in the written order. */
        public int[] slots() {
            return items.stream().mapToInt(ClientComponents.DisplayItem::slot).distinct().toArray();
        }
    }

    /** A test hook: told of every payload {@link #playAnimation} addresses to a tracking player. */
    public interface Listener {
        void addressed(ServerPlayer player, BlockAnimPayload payload);
    }

    private static final Map<Block, Entry> BY_BLOCK = new IdentityHashMap<>();
    private static final Map<Block, BlockEntityType<MsmDisplayBlockEntity>> OWN_TYPES = new IdentityHashMap<>();
    private static final List<Entry> ENTRIES = new ArrayList<>();
    private static boolean payloadRegistered;
    private static volatile Listener listener;

    /**
     * Whether a block of {@code definition} needs a display block entity of its own: a {@code model}, neither
     * {@code msm:container} nor {@code msm:machine}, and no {@code msm:weathering} (a weathering block is built by
     * {@code Weathering}, whose classes carry a block entity only for a container; such a block keeps its weathering and
     * shows no model, with a warning). {@code BlockEntityHooks.wantsBlockEntity} builds such a block as an
     * {@code MsmContainerBlock}.
     */
    public static boolean wantsOwnEntity(BlockDefinition definition) {
        BlockComponents c = definition.components();
        return c.container().isEmpty() && c.machine().isEmpty() && !weathers(definition)
                && c.display().map(d -> d.model().isPresent()).orElse(false);
    }

    private static boolean weathers(BlockDefinition definition) {
        return definition.components().weathering().isPresent() && BlockType.WEATHERING_TYPES.contains(definition.type());
    }

    /**
     * Registers the {@link MsmDisplayBlockEntity} type of a display-only block with the block's id, right after the block
     * (from {@code BlockEntityHooks.afterBlockRegistered}). An id already in the registry is a load error: the block stays
     * registered and shows nothing.
     */
    public static void registerOwnEntity(RawDefinition raw, MsmContainerBlock block, List<String> errors) {
        Identifier id = raw.id();
        if (BuiltInRegistries.BLOCK_ENTITY_TYPE.containsKey(id)) {
            String message = raw.describe() + ": components: msm:display: block entity type " + id
                    + " is already registered; the block shows nothing";
            errors.add(message);
            MsmRuntime.LOGGER.error("[{}] {}", MsmRuntime.MOD_ID, message);
            return;
        }
        // Named in full: an ejected project cuts this method, and its copy keeps this file's imports (ADR 0158 D8).
        BlockEntityType<MsmDisplayBlockEntity> type = dev.mcsupermods.runtime.registry.OwnBlockEntityTypes.create(
                (pos, state) -> new MsmDisplayBlockEntity(OWN_TYPES.get(block), pos, state), block);
        Registry.register(BuiltInRegistries.BLOCK_ENTITY_TYPE, id, type);
        OWN_TYPES.put(block, type);
        BlockEntityHooks.countBlockEntityType();
    }

    /** The display block entity of a display-only {@code block}, or {@code null} when it has none (from {@code newBlockEntity}). */
    public static BlockEntity newOwnEntity(Block block, BlockPos pos, BlockState state) {
        BlockEntityType<MsmDisplayBlockEntity> type = OWN_TYPES.get(block);
        return type == null ? null : new MsmDisplayBlockEntity(type, pos, state);
    }

    /**
     * Registers the payload type and resolves every display block of {@code report} (the checks above, one warning
     * each); logs {@code registered N display block(s)}. Called once from {@code MsmRuntime.onInitialize}, after every
     * block and block entity type is registered.
     */
    public static LoadReport register(LoadReport report) {
        if (!payloadRegistered) {
            payloadRegistered = true;
            dev.mcsupermods.runtime.net.PayloadTypes.clientbound(BlockAnimPayload.TYPE, BlockAnimPayload.CODEC); // in full, as above
        }
        Map<Identifier, String> files = new HashMap<>();
        for (RawDefinition raw : report.definitions()) {
            if (raw.kind().equals("block")) {
                files.putIfAbsent(raw.id(), raw.describe());
            }
        }
        List<String> warnings = new ArrayList<>();
        Map<Identifier, Entry> found = new LinkedHashMap<>();
        for (Identifier id : report.blocks()) {
            Block block = BuiltInRegistries.BLOCK.getValue(id);
            if (!(block instanceof DrivenBlock driven)) {
                continue;
            }
            Optional<ClientComponents.Display> display = driven.driver().definition().components().display();
            if (display.isEmpty()) {
                continue;
            }
            String prefix = files.getOrDefault(id, "block " + id) + ": components: msm:display: ";
            if (!(block instanceof MsmContainerBlock) && weathers(driven.driver().definition())) {
                warnings.add(prefix + "a weathering block without msm:container or msm:machine has no block entity; it shows nothing");
                continue;
            }
            resolve(id, block, display.get(), prefix, warnings).ifPresent(entry -> found.put(id, entry));
        }
        BY_BLOCK.clear();
        ENTRIES.clear();
        for (Entry entry : found.values()) {
            BY_BLOCK.put(entry.block(), entry);
            ENTRIES.add(entry);
        }
        for (String warning : warnings) {
            MsmRuntime.LOGGER.warn("[{}] {}", MsmRuntime.MOD_ID, warning);
        }
        MsmRuntime.LOGGER.info("[{}] registered {} display block(s)", MsmRuntime.MOD_ID, ENTRIES.size());
        return report.withWarnings(warnings);
    }

    private static Optional<Entry> resolve(Identifier id, Block block, ClientComponents.Display display, String prefix,
            List<String> warnings) {
        if (block instanceof MsmDoubleChestBlock) {
            warnings.add(prefix + "a double chest is drawn by vanilla's chest renderer; it shows nothing");
            return Optional.empty();
        }
        if (!(block instanceof MsmContainerBlock holder)) {
            // Items alone (no model, so no block entity of its own); the parser drops msm:display from other types.
            if (!display.items().isEmpty()) {
                warnings.add(prefix + "items need msm:container or msm:machine, whose slots they show; nothing is shown");
            }
            return Optional.empty();
        }
        BlockEntityType<?> type;
        int slots;
        if (holder.container().isPresent() && holder.storageType() != null) {
            type = holder.storageType();
            slots = holder.container().get().perPlayer() ? 0 : holder.container().get().slotCount();
            if (holder.container().get().perPlayer() && !display.items().isEmpty()) {
                warnings.add(prefix + "a per-player chest keeps each player's items apart and its own slots empty; its items are not shown");
            }
        } else if (holder.machine().isPresent() && holder.machineType() != null) {
            type = holder.machineType();
            slots = MsmScreens.machineLayout(holder.machine().get()).size();
        } else if (holder.container().isEmpty() && holder.machine().isEmpty()) {
            type = OWN_TYPES.get(block);
            slots = 0;
            if (!display.items().isEmpty()) {
                warnings.add(prefix + "items need msm:container or msm:machine, whose slots they show; "
                        + (display.model().isPresent() ? "only the model is shown" : "nothing is shown"));
            }
        } else {
            return Optional.empty(); // the container's or machine's block entity type clashed (already an error)
        }
        List<ClientComponents.DisplayItem> items = new ArrayList<>();
        for (ClientComponents.DisplayItem item : display.items()) {
            if (item.slot() < slots) {
                items.add(item);
            } else if (slots > 0) {
                warnings.add(prefix + "item slot " + item.slot() + " is past the block's " + slots + " slot(s); it is not shown");
            }
        }
        if (type == null || items.isEmpty() && display.model().isEmpty()) {
            return Optional.empty();
        }
        return Optional.of(new Entry(id, block, type, display, items));
    }

    /** The display of {@code block}, when it shows something. */
    public static Optional<Entry> of(Block block) {
        return Optional.ofNullable(BY_BLOCK.get(block));
    }

    /** Every display block, in registration order. */
    public static Collection<Entry> entries() {
        return List.copyOf(ENTRIES);
    }

    /**
     * Plays the display model's animation {@code name} once at {@code pos} for every player tracking that chunk (ADR 0142
     * D12; the hook of the {@code play_block_animation} action and {@code World.playBlockAnimation}, B1008). The client
     * plays it on top of the state's animation; a name the model's animation file lacks plays nothing there (logged once
     * on the client). Returns false, sending nothing, when the block shows no model or the name is empty or longer than
     * {@link BlockAnimPayload#MAX_NAME}.
     */
    public static boolean playAnimation(ServerLevel level, BlockPos pos, String name) {
        Entry entry = BY_BLOCK.get(level.getBlockState(pos).getBlock());
        if (entry == null || entry.display().model().isEmpty() || name == null || name.isEmpty()
                || name.length() > BlockAnimPayload.MAX_NAME) {
            return false;
        }
        BlockAnimPayload payload = new BlockAnimPayload(pos.immutable(), name);
        Listener observer = listener;
        for (ServerPlayer player : PlayerLookup.tracking(level, pos)) {
            if (observer != null) {
                observer.addressed(player, payload);
            }
            if (canSend(player)) {
                ServerPlayNetworking.send(player, payload);
            }
        }
        return true;
    }

    /** Test hook: {@code observer} hears of every payload addressed from now on; {@code null} stops it. */
    public static void observe(Listener observer) {
        listener = observer;
    }

    private static boolean canSend(ServerPlayer player) {
        try {
            return ServerPlayNetworking.canSend(player, BlockAnimPayload.TYPE);
        } catch (RuntimeException e) {
            return false; // a GameTest's mock player has no real connection
        }
    }
}
