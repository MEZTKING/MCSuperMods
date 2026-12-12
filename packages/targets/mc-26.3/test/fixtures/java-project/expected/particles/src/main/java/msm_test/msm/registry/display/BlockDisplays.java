// Copied by MCSuperMods from its runtime (msm_runtime 1.5.36; MIT licence, see LICENSE-NOTES.md).
package msm_test.msm.registry.display;

import msm_test.msm.MsmRuntime;
import msm_test.msm.components.ClientComponents;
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
 * {@code msm_test:block_anim_v1} ({@link BlockAnimPayload}).
 *
 * <ul>
 *   <li>A block with {@code msm:container} or {@code msm:machine} shows the items of its slots: its own block entity
 *       ({@code MsmStorageBlockEntity}, {@code MsmMachineBlockEntity}) sends the shown slots, and only those, in its update
 *       tag ({@link DisplaySync}).</li>
 *   <li>A block with a {@code model} and neither gets a plain {@link MsmDisplayBlockEntity} with the block's id
 *       (the generated {@code <Name>Entity}); its {@code items}, which have no slots to show, are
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
    private static final List<Entry> ENTRIES = new ArrayList<>();
    private static boolean payloadRegistered;
    private static volatile Listener listener;

    /**
     * Registers the payload type and the display blocks the mod's {@code ModDisplays} hands over (MCSuperMods resolved
     * them when it ejected the project, with the runtime's rules; {@code ModDisplays} logs the runtime's warnings); logs
     * {@code registered N display block(s)}. Called once from the mod initialiser, after every block and block entity
     * type is registered.
     */
    public static void register(List<Entry> entries) {
        if (!payloadRegistered) {
            payloadRegistered = true;
            PayloadTypeRegistry.clientboundPlay().register(BlockAnimPayload.TYPE, BlockAnimPayload.CODEC);
        }
        BY_BLOCK.clear();
        ENTRIES.clear();
        for (Entry entry : entries) {
            BY_BLOCK.put(entry.block(), entry);
            ENTRIES.add(entry);
        }
        MsmRuntime.LOGGER.info("[{}] registered {} display block(s)", MsmRuntime.MOD_ID, ENTRIES.size());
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
