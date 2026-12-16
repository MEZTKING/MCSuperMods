package dev.mcsupermods.runtime.registry;

import com.google.common.collect.ImmutableSet;
import java.lang.reflect.Field;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import net.minecraft.core.Holder;
import net.minecraft.core.Registry;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.world.entity.ai.village.poi.PoiType;
import net.minecraft.world.level.block.BedBlock;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.block.state.properties.BedPart;

/**
 * Loader seam PoiTypes (ADR 0038 D2, ADR 0098 D2; ADR 0159 D3; B1408), NeoForge 26.3 and 26.4: registers the point of
 * interest type of a project job site, one entry for every state of the block: vanilla's public {@code PoiType} record
 * entered in its registry, whose states NeoForge maps as the type is registered; a state left unmapped is put into
 * vanilla's state map. Vanilla's private {@code PoiTypes.register}, Fabric's route on 26.4, maps the states a second time
 * after NeoForge has and fails (B1408's server start with the GameTests' content). The caller checks
 * {@code PoiTypes.hasPoi} for every state first ({@code MsmProfessions}).
 *
 * <p>It also makes project beds villager homes ({@link #addHome}, ADR 0107 D4), by the same reflection on every version.
 */
public final class PoiTypes {
    private PoiTypes() {}

    /** Nothing to look up on this route. */
    public static void init() {}

    /** The route this version takes, for the log and the GameTests. */
    public static String route() {
        return "NeoForge's point of interest registry";
    }

    /**
     * Registers {@code id} for every state of {@code block}, with vanilla workstations' one ticket and range 1. Throws
     * {@link IllegalStateException} when the registration fails.
     */
    public static Holder<PoiType> register(Identifier id, Block block) {
        Set<BlockState> states = ImmutableSet.copyOf(block.getStateDefinition().getPossibleStates());
        Holder<PoiType> holder;
        try {
            PoiType type = Registry.register(BuiltInRegistries.POINT_OF_INTEREST_TYPE, id, new PoiType(states, 1, 1));
            holder = BuiltInRegistries.POINT_OF_INTEREST_TYPE.wrapAsHolder(type);
        } catch (RuntimeException e) {
            throw new IllegalStateException("point of interest " + id + " could not be registered (" + e + ")", e);
        }
        Map<BlockState, Holder<PoiType>> map = stateMap();
        for (BlockState state : states) {
            Optional<Holder<PoiType>> mapped = net.minecraft.world.entity.ai.village.poi.PoiTypes.forState(state);
            if (mapped.isEmpty()) {
                map.put(state, holder);
            }
        }
        return holder;
    }

    /**
     * Makes every head state of {@code bed} a villager home (ADR 0107 D4 as amended after the B524 spike): joining
     * {@code #minecraft:beds} is not enough, vanilla's home point of interest type knows only its own beds. The head
     * states are put into vanilla's private, mutable state map ({@code PoiTypes.TYPE_BY_STATE}) with the holder of
     * vanilla's red bed head, the same on every version; it must run before any world loads (the block's registration).
     * States that already have a type are left alone. Returns the number of states added; throws
     * {@link IllegalStateException} when the map or the home type cannot be reached.
     */
    public static int addHome(Block bed) {
        Holder<PoiType> home = net.minecraft.world.entity.ai.village.poi.PoiTypes.forState(
                Blocks.BED.red().defaultBlockState().setValue(BedBlock.PART, BedPart.HEAD))
                .orElseThrow(() -> new IllegalStateException("vanilla's red bed has no point of interest type"));
        Map<BlockState, Holder<PoiType>> map = stateMap();
        int added = 0;
        for (BlockState state : bed.getStateDefinition().getPossibleStates()) {
            if (state.getValue(BedBlock.PART) == BedPart.HEAD && !map.containsKey(state)) {
                map.put(state, home);
                added++;
            }
        }
        return added;
    }

    /** Vanilla's private state map. */
    @SuppressWarnings("unchecked")
    private static Map<BlockState, Holder<PoiType>> stateMap() {
        try {
            Field field = net.minecraft.world.entity.ai.village.poi.PoiTypes.class.getDeclaredField("TYPE_BY_STATE");
            field.setAccessible(true);
            return (Map<BlockState, Holder<PoiType>>) field.get(null);
        } catch (ReflectiveOperationException | RuntimeException e) {
            throw new IllegalStateException("PoiTypes.TYPE_BY_STATE cannot be reached (" + e + ")", e);
        }
    }
}
