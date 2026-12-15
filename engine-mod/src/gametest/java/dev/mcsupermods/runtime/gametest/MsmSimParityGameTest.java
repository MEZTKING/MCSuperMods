package dev.mcsupermods.runtime.gametest;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonNull;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.google.gson.JsonPrimitive;
import dev.mcsupermods.runtime.MsmRuntime;
import dev.mcsupermods.runtime.events.Action;
import dev.mcsupermods.runtime.events.EventContext;
import dev.mcsupermods.runtime.events.EventListener;
import dev.mcsupermods.runtime.events.EventRunner;
import dev.mcsupermods.runtime.registry.weathering.Weathering;
import java.io.IOException;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.resources.Identifier;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.Container;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.entity.InsideBlockEffectApplier;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.inventory.AbstractContainerMenu;
import net.minecraft.world.inventory.AbstractCraftingMenu;
import net.minecraft.world.inventory.AbstractFurnaceMenu;
import net.minecraft.world.inventory.ContainerInput;
import net.minecraft.world.item.BucketItem;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.LightLayer;
import net.minecraft.world.level.block.BasePressurePlateBlock;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.block.state.properties.Property;
import net.minecraft.world.level.levelgen.LegacyRandomSource;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.Vec3;
import net.minecraft.world.phys.shapes.CollisionContext;
import net.minecraft.world.phys.shapes.VoxelShape;

/**
 * The shared Try it scenarios played in the real server (ADR 0085 D10, B397): {@code fixtures/sim-parity/scenarios.json}
 * over the fixture project's content ({@code fixtures/sim-parity/mod/<target id>/}, loaded as an extra mod through
 * {@code fabric.addMods} by {@code build.gradle.kts}). {@code @msm/sim} plays the same file in Vitest (B399), so the
 * expectations are what this runtime does, and the simulation must agree.
 *
 * <p>One GameTest per scenario, named after it ({@code stairs_outer_corner} is {@link #stairsOuterCorner});
 * {@link #everyScenarioHasAGameTest} keeps the two lists equal. Each scenario plays in its own 8 by 8 by 8 test area
 * on a stone floor: scenario position {@code (x, y, z)} is the area's {@code (x, y + 1, z)}, so the floor is the
 * scenario's {@code y = -1}, as Try it's floor. A creative mock player (no drops, no used-up stacks, as Try it) stands
 * parked above the area and is moved only to step on a block. Clean room: the test drives the game as a player
 * would and reads only the states, shapes and runtime events it can observe.
 *
 * <ul>
 *   <li>{@code place}: the player holds the block's item, looks at {@code yaw} and {@code pitch} (yaw 0 looks south,
 *       90 west; negative pitch is up) and right-clicks {@code face} of the block at {@code pos} at {@code hit}
 *       (block units from that block's corner), through {@code ServerPlayerGameMode.useItemOn} as the network
 *       handler does.</li>
 *   <li>{@code use}: the same with an empty hand (or holding {@code item}, one of it: {@code minecraft:bone_meal} is one
 *       bone meal), looking at {@code yaw}, on the top face (or {@code face}).</li>
 *   <li>{@code step_on}: the player stands on the block for one moment and leaves it: a pressure plate gets the player
 *       through {@code entityInside} (standing in it), any other block {@code stepOn} (standing on top), as the
 *       player's movement would hand them over; then the player is parked again.</li>
 *   <li>{@code wait}: {@code ticks} game ticks pass.</li>
 *   <li>{@code break}: the player breaks the block ({@code ServerPlayerGameMode.destroyBlock}).</li>
 *   <li>{@code command} (B744): {@code command} runs as the server at scenario position {@code (0, 0, 0)}, quietly; the
 *       command block scenarios place, power and check command blocks with it. With {@code "as": "player"} (B882) the
 *       mock player is {@code @s}, at the same position.</li>
 * </ul>
 *
 * <p>Any step may carry {@code expect}: {@code blocks} (a state string; only the properties it lists are compared,
 * {@code minecraft:air} is any air) and {@code shapes} (the bounds of the outline and collision shapes in pixels,
 * {@code null} for none), checked right after the step. Every scenario has {@code events} (each event the runtime
 * ran for a {@code sim_parity} block in the area: owner, event, depth, position) and {@code actions} (each action
 * with its event), in order, compared at the end.
 *
 * <p>A scenario with {@code "source": true} (B1175, ADR 0147 D17 as amended by A3, A6, A7, A8 and A11) is the one
 * {@code @msm/sim} plays in Try it's own {@code LocalWorldSource}. Here its mock player flies (as Try it's) and is
 * ticked once a game tick through {@code doTick}, as the server ticks a connected player, so its attack cooldown,
 * held and worn items and portal wait run; once it stands somewhere, the blocks it is in are handed it every tick
 * ({@code applyEffectsFromBlocks}, as the movement handler does). With {@code "survival": true} it is a survival
 * player (the portal wait). Its steps:
 *
 * <ul>
 *   <li>{@code hit}: the player hits the first {@code entity} in or near the area ({@code Player.attack}) with what its
 *       main hand holds (a weapon taken with {@code hold} a tick or more before: its attack damage applies once a tick
 *       has seen it).</li>
 *   <li>{@code hold}: {@code item} (or nothing) in the main hand, or with {@code "hand": "off"} the off hand.</li>
 *   <li>{@code wear}: {@code item} into its own equipment slot; without one, {@code slot} is emptied.</li>
 *   <li>{@code stand}: the player stands at the block's bottom centre and stays there.</li>
 *   <li>{@code give}: {@code count} of {@code item} into the inventory (the hotbar first).</li>
 *   <li>{@code click}: a click in the open menu: {@code where} {@code screen} (the block's slots: a crafting grid's
 *       0 to 8, a furnace's or machine's input, fuel and output; {@code result} for the result) or {@code hotbar},
 *       {@code button} {@code left} or {@code right}, {@code shift} for a quick move; {@code close} closes it.</li>
 *   <li>{@code age}: every ageing block in the area ({@code Weathering.Ageing} that ticks randomly), lowest first,
 *       gets one random tick from a random source that always gives 0, so every chance passes: the neighbour rule
 *       and the next stage are compared, never the odds.</li>
 * </ul>
 *
 * <p>Its checks, besides {@code blocks} and {@code shapes}: {@code light} (block and sky light of cells, read only
 * after the light engine has run the work queued so far in every chunk column of the area, A3; a scenario that reads
 * light runs with {@link LightWait#PADDING} blocks of empty bounds around it, so no other test's light reaches its
 * cells, FX5), {@code mobs} (the health of the first mob of each type,
 * {@code null} when there is none), {@code items} (a container's slot), {@code screen} and {@code hotbar} (the open
 * menu's slots and the hotbar's), {@code fired} (on a wait: how many times an event fired during it and the ticks
 * between the firings, never the tick itself, A11; those events are left out of {@code events} and {@code actions})
 * and {@code dimension} (where the player is). The fixture's {@code known} list names the scenarios the preview does
 * not match yet; the game plays them like any other.
 *
 * <p>With {@code -PupdateSimParity} ({@code msm.sim.parity.update}) nothing is compared: each scenario writes the
 * values it saw back into the file, keeping the positions and the property names listed.
 */
public class MsmSimParityGameTest {
    private static final String NS = "sim_parity";
    private static final int MAX_TICKS = 200;
    /** A source scenario's limit: the longest waits a furnace's three items (610 ticks). */
    private static final int SOURCE_MAX_TICKS = 1000;
    /** A random source whose rolls always pass: every float is 0. */
    private static final class Always extends LegacyRandomSource {
        Always() {
            super(0L);
        }

        @Override
        public float nextFloat() {
            return 0f;
        }
    }
    /** The scenario's area: the 8 by 8 by 8 empty structure. */
    private static final int AREA = 8;
    private static final double EPS = 1e-6;

    private static JsonObject document;

    // Scenarios (one per entry of scenarios.json, in its order)

    @GameTest(maxTicks = MAX_TICKS)
    public void pillarAxisFromFace(GameTestHelper helper) {
        play(helper, "pillar_axis_from_face");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void horizontalFacesThePlayer(GameTestHelper helper) {
        play(helper, "horizontal_faces_the_player");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void directionalLookingDownFacesUp(GameTestHelper helper) {
        play(helper, "directional_looking_down_faces_up");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void directionalLookingUpFacesDown(GameTestHelper helper) {
        play(helper, "directional_looking_up_faces_down");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void slabBottomOnTheFloor(GameTestHelper helper) {
        play(helper, "slab_bottom_on_the_floor");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void slabTopFromAHighSideClick(GameTestHelper helper) {
        play(helper, "slab_top_from_a_high_side_click");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void slabTopFromBelow(GameTestHelper helper) {
        play(helper, "slab_top_from_below");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void slabDoublesWhenClickedOnTop(GameTestHelper helper) {
        play(helper, "slab_doubles_when_clicked_on_top");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void slabDoublesFromBeside(GameTestHelper helper) {
        play(helper, "slab_doubles_from_beside");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void slabTopDoublesFromBelow(GameTestHelper helper) {
        play(helper, "slab_top_doubles_from_below");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void stairsFaceTheLook(GameTestHelper helper) {
        play(helper, "stairs_face_the_look");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void stairsUpsideDownFromAHighClick(GameTestHelper helper) {
        play(helper, "stairs_upside_down_from_a_high_click");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void stairsOuterCorner(GameTestHelper helper) {
        play(helper, "stairs_outer_corner");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void stairsOuterCornerOtherSide(GameTestHelper helper) {
        play(helper, "stairs_outer_corner_other_side");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void stairsInnerCorner(GameTestHelper helper) {
        play(helper, "stairs_inner_corner");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void stairsInnerCornerOtherSide(GameTestHelper helper) {
        play(helper, "stairs_inner_corner_other_side");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void stairsCornerPlacedFirst(GameTestHelper helper) {
        play(helper, "stairs_corner_placed_first");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void stairsCornerBlockedByARow(GameTestHelper helper) {
        play(helper, "stairs_corner_blocked_by_a_row");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void stairsHalvesDoNotCorner(GameTestHelper helper) {
        play(helper, "stairs_halves_do_not_corner");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void wallAloneHasAPost(GameTestHelper helper) {
        play(helper, "wall_alone_has_a_post");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void wallLineDropsTheMiddlePost(GameTestHelper helper) {
        play(helper, "wall_line_drops_the_middle_post");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void wallUnderABlockIsTall(GameTestHelper helper) {
        play(helper, "wall_under_a_block_is_tall");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void wallUnderAWall(GameTestHelper helper) {
        play(helper, "wall_under_a_wall");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void wallCornerKeepsItsPost(GameTestHelper helper) {
        play(helper, "wall_corner_keeps_its_post");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void wallJoinsBlocksAndPanes(GameTestHelper helper) {
        play(helper, "wall_joins_blocks_and_panes");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void fenceAloneIsAPost(GameTestHelper helper) {
        play(helper, "fence_alone_is_a_post");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void fencesJoinEachOtherAndBlocks(GameTestHelper helper) {
        play(helper, "fences_join_each_other_and_blocks");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void woodenAndStoneFencesDoNotJoin(GameTestHelper helper) {
        play(helper, "wooden_and_stone_fences_do_not_join");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void fenceJoinsAGateByItsSides(GameTestHelper helper) {
        play(helper, "fence_joins_a_gate_by_its_sides");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void paneAndFenceDoNotJoin(GameTestHelper helper) {
        play(helper, "pane_and_fence_do_not_join");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void panesJoinEachOther(GameTestHelper helper) {
        play(helper, "panes_join_each_other");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void gateFacesTheLook(GameTestHelper helper) {
        play(helper, "gate_faces_the_look");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void gateOpensAwayFromThePlayer(GameTestHelper helper) {
        play(helper, "gate_opens_away_from_the_player");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void gateInAWallIsLowered(GameTestHelper helper) {
        play(helper, "gate_in_a_wall_is_lowered");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void doorFacesTheLookAndHingesByTheClick(GameTestHelper helper) {
        play(helper, "door_faces_the_look_and_hinges_by_the_click");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void doorHingeFacingEast(GameTestHelper helper) {
        play(helper, "door_hinge_facing_east");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void doorsPairTheirHinges(GameTestHelper helper) {
        play(helper, "doors_pair_their_hinges");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void doorHingeFollowsSolidBlocks(GameTestHelper helper) {
        play(helper, "door_hinge_follows_solid_blocks");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void doorOpensByHand(GameTestHelper helper) {
        play(helper, "door_opens_by_hand");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void ironDoorByHand(GameTestHelper helper) {
        play(helper, "iron_door_by_hand");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void goldDoorByHand(GameTestHelper helper) {
        play(helper, "gold_door_by_hand");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void stoneDoorByHand(GameTestHelper helper) {
        play(helper, "stone_door_by_hand");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void copperDoorByHand(GameTestHelper helper) {
        play(helper, "copper_door_by_hand");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void doorBreaksWithBothHalves(GameTestHelper helper) {
        play(helper, "door_breaks_with_both_halves");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void doorNeedsGround(GameTestHelper helper) {
        play(helper, "door_needs_ground");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void trapdoorOnASide(GameTestHelper helper) {
        play(helper, "trapdoor_on_a_side");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void trapdoorOnFloorAndCeiling(GameTestHelper helper) {
        play(helper, "trapdoor_on_floor_and_ceiling");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void trapdoorOpensByHandIronDoesNot(GameTestHelper helper) {
        play(helper, "trapdoor_opens_by_hand_iron_does_not");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void buttonOnFloorWallAndCeiling(GameTestHelper helper) {
        play(helper, "button_on_floor_wall_and_ceiling");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void woodenButtonStaysPressed30Ticks(GameTestHelper helper) {
        play(helper, "wooden_button_stays_pressed_30_ticks");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void stoneButtonStaysPressed20Ticks(GameTestHelper helper) {
        play(helper, "stone_button_stays_pressed_20_ticks");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void buttonPressTicks(GameTestHelper helper) {
        play(helper, "button_press_ticks");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void buttonGoesWithItsBlock(GameTestHelper helper) {
        play(helper, "button_goes_with_its_block");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void woodenPlateReleasesAfter20Ticks(GameTestHelper helper) {
        play(helper, "wooden_plate_releases_after_20_ticks");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void stonePlateReleasesAfter20Ticks(GameTestHelper helper) {
        play(helper, "stone_plate_releases_after_20_ticks");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void weightedPlatePower(GameTestHelper helper) {
        play(helper, "weighted_plate_power");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void plateRestsOnAFenceNotASlab(GameTestHelper helper) {
        play(helper, "plate_rests_on_a_fence_not_a_slab");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void signalPlacedRunsOnPlace(GameTestHelper helper) {
        play(helper, "signal_placed_runs_on_place");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void signalUsedRunsOnInteract(GameTestHelper helper) {
        play(helper, "signal_used_runs_on_interact");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void signalBrokenRunsOnBreak(GameTestHelper helper) {
        play(helper, "signal_broken_runs_on_break");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void signalSteppedOnRunsOnStep(GameTestHelper helper) {
        play(helper, "signal_stepped_on_runs_on_step");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void signalInOrder(GameTestHelper helper) {
        play(helper, "signal_in_order");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void leavesPlaceAsABlock(GameTestHelper helper) {
        play(helper, "leaves_place_as_a_block");
    }

    // Vanilla parity 3, batch 1 (B519, B520): strands, columns, lichen, dripleaves, the pot and the double chest

    @GameTest(maxTicks = MAX_TICKS)
    public void strandLengthensOnItsTip(GameTestHelper helper) {
        play(helper, "strand_lengthens_on_its_tip");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void strandGrowsByBoneMeal(GameTestHelper helper) {
        play(helper, "strand_grows_by_bone_meal");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void strandBreaksAboveAGap(GameTestHelper helper) {
        play(helper, "strand_breaks_above_a_gap");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void berriesRipenAndArePicked(GameTestHelper helper) {
        play(helper, "berries_ripen_and_are_picked");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void cactusColumnFallsWithItsBase(GameTestHelper helper) {
        play(helper, "cactus_column_falls_with_its_base");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void bambooItemPlantsAShoot(GameTestHelper helper) {
        play(helper, "bamboo_item_plants_a_shoot");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void bambooShootGrowsByBoneMeal(GameTestHelper helper) {
        play(helper, "bamboo_shoot_grows_by_bone_meal");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void lichenCoversFaces(GameTestHelper helper) {
        play(helper, "lichen_covers_faces");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void bigLeafOnALeafTurnsIntoStem(GameTestHelper helper) {
        play(helper, "big_leaf_on_a_leaf_turns_into_stem");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void smallLeafTakesTwoBlocks(GameTestHelper helper) {
        play(helper, "small_leaf_takes_two_blocks");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void potTakesOnlyListedPlants(GameTestHelper helper) {
        play(helper, "pot_takes_only_listed_plants");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void doubleChestPairsAndSplits(GameTestHelper helper) {
        play(helper, "double_chest_pairs_and_splits");
    }

    // Vanilla parity 3, batch 2 (B540; recorded by B541)

    @GameTest(maxTicks = MAX_TICKS)
    public void fluidCauldronFillsAndEmpties(GameTestHelper helper) {
        play(helper, "fluid_cauldron_fills_and_empties");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void lavaLikeCauldronIsFullOnly(GameTestHelper helper) {
        play(helper, "lava_like_cauldron_is_full_only");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void fluidSourceMixesWithLava(GameTestHelper helper) {
        play(helper, "fluid_source_mixes_with_lava");
    }

    // Live views 2 (B614; recorded by the B614 follow-up)

    @GameTest(maxTicks = MAX_TICKS)
    public void vanillaRulesAxeStrips(GameTestHelper helper) {
        play(helper, "vanilla_rules_axe_strips");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void vanillaRulesShovelFlattensWithAirAbove(GameTestHelper helper) {
        play(helper, "vanilla_rules_shovel_flattens_with_air_above");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void vanillaRulesHoeTills(GameTestHelper helper) {
        play(helper, "vanilla_rules_hoe_tills");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void vanillaRulesHoneycombWaxesAndAxeUnwaxes(GameTestHelper helper) {
        play(helper, "vanilla_rules_honeycomb_waxes_and_axe_unwaxes");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void vanillaToolsOnVanillaBlocks(GameTestHelper helper) {
        play(helper, "vanilla_tools_on_vanilla_blocks");
    }

    // Command blocks (B744, ADR 0132 K29): command and wait steps. A game rule is the whole server's, so the two
    // scenarios that change one run in their own environment (a batch of their own, the rule put back after it)
    // rather than beside the others.

    @GameTest(maxTicks = MAX_TICKS)
    public void commandBlockDataFromSetblockFillAndClone(GameTestHelper helper) {
        play(helper, "command_block_data_from_setblock_fill_and_clone");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void commandBlockImpulseRunsOnceOnARisingEdge(GameTestHelper helper) {
        play(helper, "command_block_impulse_runs_once_on_a_rising_edge");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void commandBlockAlwaysActiveImpulseRunsOnceWhenSet(GameTestHelper helper) {
        play(helper, "command_block_always_active_impulse_runs_once_when_set");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void commandBlockRepeatingRunsEveryTickAfterTheTickFunction(GameTestHelper helper) {
        play(helper, "command_block_repeating_runs_every_tick_after_the_tick_function");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void commandBlockChainFollowsFacingAndTurns(GameTestHelper helper) {
        play(helper, "command_block_chain_follows_facing_and_turns");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void commandBlockChainWithoutAutoNeedsItsOwnPower(GameTestHelper helper) {
        play(helper, "command_block_chain_without_auto_needs_its_own_power");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void commandBlockConditionalReadsTheBlockBehind(GameTestHelper helper) {
        play(helper, "command_block_conditional_reads_the_block_behind");
    }

    @GameTest(maxTicks = MAX_TICKS, environment = "msm_runtime_gametest:b744_sequence_one")
    public void commandBlockChainStopsAtTheSequenceLength(GameTestHelper helper) {
        play(helper, "command_block_chain_stops_at_the_sequence_length");
    }

    @GameTest(maxTicks = MAX_TICKS, environment = "msm_runtime_gametest:b744_command_blocks_off")
    public void commandBlockRuleTurnsCommandBlocksOff(GameTestHelper helper) {
        play(helper, "command_block_rule_turns_command_blocks_off");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void clearStoresHowManyItemsItTook(GameTestHelper helper) {
        play(helper, "clear_stores_how_many_items_it_took");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void headSlotHoldsWhatItemReplacePutsThere(GameTestHelper helper) {
        play(helper, "head_slot_holds_what_item_replace_puts_there");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void fillCountsAirItTurnsToCaveAir(GameTestHelper helper) {
        play(helper, "fill_counts_air_it_turns_to_cave_air");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void executeIfBlocksIsAllOrNothing(GameTestHelper helper) {
        play(helper, "execute_if_blocks_is_all_or_nothing");
    }

    // Redstone (B902): the first-level behaviours of the signal engine, as commands and waits.

    @GameTest(maxTicks = MAX_TICKS)
    public void redstoneDustLosesOneABlock(GameTestHelper helper) {
        play(helper, "redstone_dust_loses_one_a_block");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void redstoneTorchTurnsOffTwoTicksAfterItsBlockIsPowered(GameTestHelper helper) {
        play(helper, "redstone_torch_turns_off_two_ticks_after_its_block_is_powered");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void redstoneRepeaterWaitsItsDelay(GameTestHelper helper) {
        play(helper, "redstone_repeater_waits_its_delay");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void redstoneRepeaterLockedFromTheSide(GameTestHelper helper) {
        play(helper, "redstone_repeater_locked_from_the_side");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void redstoneComparatorSubtractsItsSide(GameTestHelper helper) {
        play(helper, "redstone_comparator_subtracts_its_side");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void redstoneComparatorReadsAContainer(GameTestHelper helper) {
        play(helper, "redstone_comparator_reads_a_container");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void redstoneObserverGivesAShortPulse(GameTestHelper helper) {
        play(helper, "redstone_observer_gives_a_short_pulse");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void redstonePistonPushesAndPullsBack(GameTestHelper helper) {
        play(helper, "redstone_piston_pushes_and_pulls_back");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void redstoneLampGoesOutAfterItsOffDelay(GameTestHelper helper) {
        play(helper, "redstone_lamp_goes_out_after_its_off_delay");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void redstonePlateLetsGoAfterItsTime(GameTestHelper helper) {
        play(helper, "redstone_plate_lets_go_after_its_time");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void redstoneHopperLockedWhilePowered(GameTestHelper helper) {
        play(helper, "redstone_hopper_locked_while_powered");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void redstoneDropperFiresIntoAChest(GameTestHelper helper) {
        play(helper, "redstone_dropper_fires_into_a_chest");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void redstonePistonPoweredFromAboveMovesOnANeighbourChange(GameTestHelper helper) {
        play(helper, "redstone_piston_powered_from_above_moves_on_a_neighbour_change");
    }

    @GameTest(maxTicks = MAX_TICKS)
    public void redstoneStickyPistonMovesASlimeStructure(GameTestHelper helper) {
        play(helper, "redstone_sticky_piston_moves_a_slime_structure");
    }

    // The file and the fixture

    // Source scenarios (B1175)

    @GameTest(maxTicks = LightWait.MAX_TICKS, padding = LightWait.PADDING)
    public void lightTorchInAClosedRoom(GameTestHelper helper) {
        play(helper, "light_torch_in_a_closed_room");
    }

    @GameTest(maxTicks = LightWait.MAX_TICKS, padding = LightWait.PADDING)
    public void lightTwoSourcesMeet(GameTestHelper helper) {
        play(helper, "light_two_sources_meet");
    }

    @GameTest(maxTicks = LightWait.MAX_TICKS, padding = LightWait.PADDING)
    public void lightLampSwitchedOnAndOff(GameTestHelper helper) {
        play(helper, "light_lamp_switched_on_and_off");
    }

    @GameTest(maxTicks = LightWait.MAX_TICKS, padding = LightWait.PADDING)
    public void lightGoesWhenTheTorchIsBroken(GameTestHelper helper) {
        play(helper, "light_goes_when_the_torch_is_broken");
    }

    @GameTest(maxTicks = LightWait.MAX_TICKS, padding = LightWait.PADDING)
    public void lightThroughABottomSlabInAWall(GameTestHelper helper) {
        play(helper, "light_through_a_bottom_slab_in_a_wall");
    }

    @GameTest(maxTicks = LightWait.MAX_TICKS, padding = LightWait.PADDING)
    public void lightSkyThroughAGlassRoof(GameTestHelper helper) {
        play(helper, "light_sky_through_a_glass_roof");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void mobHandHitsInsideAndAfterTheHurtWindow(GameTestHelper helper) {
        play(helper, "mob_hand_hits_inside_and_after_the_hurt_window");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void mobStrongerHitWhileHurtDealsTheDifference(GameTestHelper helper) {
        play(helper, "mob_stronger_hit_while_hurt_deals_the_difference");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void mobProjectBladeAndTheAttackCooldown(GameTestHelper helper) {
        play(helper, "mob_project_blade_and_the_attack_cooldown");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void mobDiesAndIsRemovedTwentyTicksLater(GameTestHelper helper) {
        play(helper, "mob_dies_and_is_removed_twenty_ticks_later");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void craftTwoByTwoStoneGivesTheProjectBricks(GameTestHelper helper) {
        play(helper, "craft_two_by_two_stone_gives_the_project_bricks");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void craftVanillaPlanksFromALog(GameTestHelper helper) {
        play(helper, "craft_vanilla_planks_from_a_log");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void chestClicksMoveItems(GameTestHelper helper) {
        play(helper, "chest_clicks_move_items");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void furnaceSmeltsRawIronWithCoal(GameTestHelper helper) {
        play(helper, "furnace_smelts_raw_iron_with_coal");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void machineGrindsCobblestoneWithCoal(GameTestHelper helper) {
        play(helper, "machine_grinds_cobblestone_with_coal");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void heldPurseFiresEveryTenTicksInEitherHand(GameTestHelper helper) {
        play(helper, "held_purse_fires_every_ten_ticks_in_either_hand");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void wornCrownFiresOnlyOnTheHead(GameTestHelper helper) {
        play(helper, "worn_crown_fires_only_on_the_head");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void portalFrameOfTwoByThreeLights(GameTestHelper helper) {
        play(helper, "portal_frame_of_two_by_three_lights");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void portalFrameTooNarrowIsRefused(GameTestHelper helper) {
        play(helper, "portal_frame_too_narrow_is_refused");
    }

    @GameTest(maxTicks = LightWait.MAX_TICKS, padding = LightWait.PADDING)
    public void lightTorchInTheOpen(GameTestHelper helper) {
        play(helper, "light_torch_in_the_open");
    }

    @GameTest(maxTicks = LightWait.MAX_TICKS, padding = LightWait.PADDING)
    public void lightFlowsOutOfABrokenWall(GameTestHelper helper) {
        play(helper, "light_flows_out_of_a_broken_wall");
    }

    @GameTest(maxTicks = LightWait.MAX_TICKS, padding = LightWait.PADDING)
    public void lightSkyUnderLeaves(GameTestHelper helper) {
        play(helper, "light_sky_under_leaves");
    }

    @GameTest(maxTicks = LightWait.MAX_TICKS, padding = LightWait.PADDING)
    public void lightSkyDownAWaterColumn(GameTestHelper helper) {
        play(helper, "light_sky_down_a_water_column");
    }

    @GameTest(maxTicks = LightWait.MAX_TICKS, padding = LightWait.PADDING)
    public void lightSkyUnderAStoneRoof(GameTestHelper helper) {
        play(helper, "light_sky_under_a_stone_roof");
    }

    @GameTest(maxTicks = LightWait.MAX_TICKS, padding = LightWait.PADDING)
    public void lightFromTheLightBlock(GameTestHelper helper) {
        play(helper, "light_from_the_light_block");
    }

    @GameTest(maxTicks = LightWait.MAX_TICKS, padding = LightWait.PADDING)
    public void lightThroughStairsInATunnel(GameTestHelper helper) {
        play(helper, "light_through_stairs_in_a_tunnel");
    }

    @GameTest(maxTicks = LightWait.MAX_TICKS, padding = LightWait.PADDING)
    public void lightSkyThroughThinBlocks(GameTestHelper helper) {
        play(helper, "light_sky_through_thin_blocks");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void typeCakeIsEatenASliceAtATime(GameTestHelper helper) {
        play(helper, "type_cake_is_eaten_a_slice_at_a_time");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void typeBerryBushRipensByBoneMealAndIsPicked(GameTestHelper helper) {
        play(helper, "type_berry_bush_ripens_by_bone_meal_and_is_picked");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void typeTallPlantHasTwoHalves(GameTestHelper helper) {
        play(helper, "type_tall_plant_has_two_halves");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void typePottedPlantGivesItsPlantBack(GameTestHelper helper) {
        play(helper, "type_potted_plant_gives_its_plant_back");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void typeVineHangsOnTheClickedSide(GameTestHelper helper) {
        play(helper, "type_vine_hangs_on_the_clicked_side");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void typeSeaPicklesStackToThree(GameTestHelper helper) {
        play(helper, "type_sea_pickles_stack_to_three");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void typeCarpetGoesWithTheBlockBelow(GameTestHelper helper) {
        play(helper, "type_carpet_goes_with_the_block_below");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void typeLayersStackALayerAClick(GameTestHelper helper) {
        play(helper, "type_layers_stack_a_layer_a_click");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void typeCocoaOnAJungleLogGrowsByBoneMeal(GameTestHelper helper) {
        play(helper, "type_cocoa_on_a_jungle_log_grows_by_bone_meal");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void typeCandlesStackLightAndGoOut(GameTestHelper helper) {
        play(helper, "type_candles_stack_light_and_go_out");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void typeBedHasAFootAndAHead(GameTestHelper helper) {
        play(helper, "type_bed_has_a_foot_and_a_head");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void typeLadderOnAWall(GameTestHelper helper) {
        play(helper, "type_ladder_on_a_wall");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void typeTorchOnTheFloorAndOnAWall(GameTestHelper helper) {
        play(helper, "type_torch_on_the_floor_and_on_a_wall");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void typeLanternStandsAndHangs(GameTestHelper helper) {
        play(helper, "type_lantern_stands_and_hangs");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void typeChainRunsAlongTheClickedAxis(GameTestHelper helper) {
        play(helper, "type_chain_runs_along_the_clicked_axis");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void typeRodFacesOutOfTheClickedFace(GameTestHelper helper) {
        play(helper, "type_rod_faces_out_of_the_clicked_face");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void typeSignStandsAndGoesOnWalls(GameTestHelper helper) {
        play(helper, "type_sign_stands_and_goes_on_walls");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void hangingSignUnderABlockAndOnAWall(GameTestHelper helper) {
        play(helper, "hanging_sign_under_a_block_and_on_a_wall");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void typeStemNeedsFarmland(GameTestHelper helper) {
        play(helper, "type_stem_needs_farmland");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void typeScaffoldingBuildsOutSixAndFalls(GameTestHelper helper) {
        play(helper, "type_scaffolding_builds_out_six_and_falls");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void weatheringAgesAStageATimeToTheLast(GameTestHelper helper) {
        play(helper, "weathering_ages_a_stage_a_time_to_the_last");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void weatheringIsHeldByALowerStageNearby(GameTestHelper helper) {
        play(helper, "weathering_is_held_by_a_lower_stage_nearby");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void weatheringWaxedNeverAges(GameTestHelper helper) {
        play(helper, "weathering_waxed_never_ages");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void doorAgesBothHalvesTogether(GameTestHelper helper) {
        play(helper, "door_ages_both_halves_together");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void entityInsideFiresWithItsCooldown(GameTestHelper helper) {
        play(helper, "entity_inside_fires_with_its_cooldown");
    }

    @GameTest(maxTicks = SOURCE_MAX_TICKS)
    public void portalTravelAfterTheWait(GameTestHelper helper) {
        play(helper, "portal_travel_after_the_wait");
    }

    @GameTest
    public void everyScenarioHasAGameTest(GameTestHelper helper) {
        TreeSet<String> inFile = new TreeSet<>();
        for (JsonElement scenario : document().getAsJsonArray("scenarios")) {
            String name = scenario.getAsJsonObject().get("name").getAsString();
            helper.assertTrue(inFile.add(name), "scenario " + name + " is listed twice");
        }
        TreeSet<String> tests = new TreeSet<>();
        for (Method method : MsmSimParityGameTest.class.getDeclaredMethods()) {
            if (method.isAnnotationPresent(GameTest.class) && !method.getName().equals("everyScenarioHasAGameTest")
                    && !method.getName().equals("fixtureModIsLoaded")) {
                tests.add(snakeCase(method.getName()));
            }
        }
        helper.assertValueEqual(tests, inFile, "GameTests against the scenarios of scenarios.json");
        helper.succeed();
    }

    @GameTest
    public void fixtureModIsLoaded(GameTestHelper helper) {
        for (String path : List.of("base", "signal", "stairs", "door", "plate", "weighted_plate")) {
            Identifier id = Identifier.fromNamespaceAndPath(NS, path);
            helper.assertTrue(BuiltInRegistries.BLOCK.containsKey(id), "block " + id + " is not registered (is fabric.addMods set?)");
        }
        List<String> errors = MsmRuntime.report().errors().stream().filter(e -> e.contains(NS)).toList();
        helper.assertTrue(errors.isEmpty(), "errors loading the fixture: " + errors);
        helper.succeed();
    }

    /** {@code stairsOuterCorner} to {@code stairs_outer_corner}; a number starts a word ({@code pressed30Ticks}). */
    static String snakeCase(String camel) {
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < camel.length(); i++) {
            char c = camel.charAt(i);
            boolean digitStarts = Character.isDigit(c) && i > 0 && !Character.isDigit(camel.charAt(i - 1));
            if (Character.isUpperCase(c) || digitStarts) {
                out.append('_');
            }
            out.append(Character.toLowerCase(c));
        }
        return out.toString();
    }

    private static Path file() {
        String path = System.getProperty("msm.sim.parity.scenarios");
        if (path == null || path.isBlank()) {
            throw new IllegalStateException("msm.sim.parity.scenarios is not set; run through engine-mod's runGameTest");
        }
        return Path.of(path);
    }

    private static boolean updating() {
        return Boolean.getBoolean("msm.sim.parity.update");
    }

    private static synchronized JsonObject document() {
        if (document == null) {
            try {
                document = JsonParser.parseString(Files.readString(file(), StandardCharsets.UTF_8)).getAsJsonObject();
            } catch (IOException e) {
                throw new IllegalStateException("cannot read " + file(), e);
            }
            if (document.get("format").getAsInt() != 1) {
                throw new IllegalStateException(file() + ": format " + document.get("format") + ", expected 1");
            }
        }
        return document;
    }

    private static synchronized void writeDocument() {
        try {
            Files.writeString(file(), CompactJson.write(document()) + "\n", StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new IllegalStateException("cannot write " + file(), e);
        }
    }

    private static JsonObject scenario(String name) {
        for (JsonElement scenario : document().getAsJsonArray("scenarios")) {
            if (scenario.getAsJsonObject().get("name").getAsString().equals(name)) {
                return scenario.getAsJsonObject();
            }
        }
        throw new IllegalArgumentException("no scenario " + name + " in " + file());
    }

    private static void play(GameTestHelper helper, String name) {
        new Run(helper, scenario(name)).start();
    }

    /** One scenario being played. */
    private static final class Run implements EventListener {
        private final GameTestHelper helper;
        private final JsonObject scenario;
        private final String name;
        private final ServerLevel level;
        private final BlockPos origin;
        private final ServerPlayer player;
        private final List<String> problems = new ArrayList<>();
        private final JsonArray events = new JsonArray();
        private final JsonArray actions = new JsonArray();
        /** A source scenario (B1175): the player is ticked once a game tick. */
        private final boolean source;
        /** The events a {@code fired} check counts, and the game times they fired at in the current wait. */
        private final Set<String> firedNames = new HashSet<>();
        private final Map<String, List<Long>> firings = new HashMap<>();
        /** Whether the player stands somewhere (a {@code stand} step) rather than parked. */
        private boolean standing;
        /** A source scenario's wait in progress: the ticks left and what runs after them. */
        private int ticksLeft;
        private Runnable afterWait;
        /** The light work a {@code light} check waits for, and what runs once it is done. */
        private CompletableFuture<?> lightRun;
        private Runnable afterLightRun;

        Run(GameTestHelper helper, JsonObject scenario) {
            this.helper = helper;
            this.scenario = scenario;
            this.name = scenario.get("name").getAsString();
            this.level = helper.getLevel();
            this.origin = helper.absolutePos(BlockPos.ZERO);
            this.source = scenario.has("source") && scenario.get("source").getAsBoolean();
            this.player = helper.makeMockServerPlayerInLevel();
            boolean survival = scenario.has("survival") && scenario.get("survival").getAsBoolean();
            player.setGameMode(survival ? GameType.SURVIVAL : GameType.CREATIVE);
            if (source && !survival) {
                player.getAbilities().flying = true;
            }
            for (JsonElement step : scenario.getAsJsonArray("steps")) {
                JsonObject expect = step.getAsJsonObject().getAsJsonObject("expect");
                if (expect != null && expect.has("fired")) {
                    expect.getAsJsonArray("fired").forEach(f -> firedNames.add(f.getAsJsonObject().get("event").getAsString()));
                }
            }
            park();
        }

        void start() {
            for (int x = 0; x < AREA; x++) {
                for (int z = 0; z < AREA; z++) {
                    helper.setBlock(new BlockPos(x, 0, z), Blocks.STONE);
                }
            }
            EventRunner.addListener(this);
            if (source) {
                helper.onEachTick(() -> {
                    try {
                        onTick();
                    } catch (RuntimeException e) {
                        EventRunner.removeListener(this);
                        throw e;
                    }
                });
            }
            runFrom(0);
        }

        private void runFrom(int index) {
            try {
                JsonArray steps = scenario.getAsJsonArray("steps");
                for (int i = index; i < steps.size(); i++) {
                    JsonObject step = steps.get(i).getAsJsonObject();
                    String where = "step " + (i + 1) + " (" + step.get("step").getAsString() + ")";
                    if (step.get("step").getAsString().equals("wait")) {
                        int next = i + 1;
                        if (source) {
                            firings.clear();
                            waitTicks(step.get("ticks").getAsInt(), () -> afterLight(step, () -> {
                                expect(step, where);
                                runFrom(next);
                            }));
                            return;
                        }
                        helper.runAfterDelay(step.get("ticks").getAsInt(), () -> {
                            expect(step, where);
                            runFrom(next);
                        });
                        return;
                    }
                    perform(step, where);
                    expect(step, where);
                }
            } catch (RuntimeException e) {
                EventRunner.removeListener(this);
                throw e;
            }
            finish();
        }

        /**
         * {@code ticks} game ticks with the player ticked in each, then {@code then}. A source scenario is driven by one
         * {@code onEachTick} callback ({@link #onTick}) rather than a {@code runAfterDelay} a tick, which nested in its
         * own callback once crashed the GameTest server (B541, engine-mod's notes).
         */
        private void waitTicks(int ticks, Runnable then) {
            if (ticks <= 0) {
                then.run();
                return;
            }
            ticksLeft = ticks;
            afterWait = then;
        }

        /** One game tick of a source scenario: a tick of a wait, or a look at the light engine's work. */
        private void onTick() {
            if (ticksLeft > 0) {
                tickPlayer();
                ticksLeft--;
                if (ticksLeft == 0) {
                    Runnable then = afterWait;
                    afterWait = null;
                    then.run();
                }
                return;
            }
            if (lightRun != null && lightRun.isDone()) {
                Runnable then = afterLightRun;
                lightRun = null;
                afterLightRun = null;
                then.run();
            }
        }

        /** The player's tick, as the server gives a connected player: the blocks it stands in, then {@code doTick}. */
        private void tickPlayer() {
            if (standing) {
                player.applyEffectsFromBlocks(player.position(), player.position());
            }
            player.doTick();
        }

        /**
         * Runs {@code then} once the light engine has run the light work queued so far for every chunk column of the
         * area, not only the columns of the cells a {@code light} check reads: a torch or a wall in the next column
         * changes those cells too (A3: never at an exact tick; see {@link LightWait}); at once when the step reads no
         * light.
         */
        private void afterLight(JsonObject step, Runnable then) {
            JsonObject expect = step.getAsJsonObject("expect");
            if (expect == null || !expect.has("light")) {
                then.run();
                return;
            }
            lightRun = LightWait.queuedInStructure(helper);
            afterLightRun = then;
        }

        private void finish() {
            EventRunner.removeListener(this);
            if (player.level() != level) {
                // A traveller (portal_travel_after_the_wait) leaves the other dimension with the test.
                level.getServer().getPlayerList().remove(player);
            }
            if (updating()) {
                scenario.add("events", events);
                scenario.add("actions", actions);
                writeDocument();
                helper.succeed();
                return;
            }
            compareList("events", scenario.getAsJsonArray("events"), events);
            compareList("actions", scenario.getAsJsonArray("actions"), actions);
            if (problems.isEmpty()) {
                helper.succeed();
            } else {
                helper.fail("sim parity scenario " + name + ":\n  " + String.join("\n  ", problems));
            }
        }

        private void compareList(String what, JsonArray expected, JsonArray actual) {
            List<String> want = new ArrayList<>();
            expected.forEach(e -> want.add(CompactJson.inline(e)));
            List<String> got = new ArrayList<>();
            actual.forEach(e -> got.add(CompactJson.inline(e)));
            if (!want.equals(got)) {
                problems.add(what + ": expected " + want + ", got " + got);
            }
        }

        // Positions

        private BlockPos abs(JsonArray pos) {
            return origin.offset(pos.get(0).getAsInt(), pos.get(1).getAsInt() + 1, pos.get(2).getAsInt());
        }

        private JsonArray scenarioPos(BlockPos abs) {
            JsonArray out = new JsonArray();
            out.add(abs.getX() - origin.getX());
            out.add(abs.getY() - origin.getY() - 1);
            out.add(abs.getZ() - origin.getZ());
            return out;
        }

        private boolean inArea(BlockPos abs) {
            int x = abs.getX() - origin.getX();
            int y = abs.getY() - origin.getY();
            int z = abs.getZ() - origin.getZ();
            return x >= 0 && x < AREA && y >= 0 && y < AREA && z >= 0 && z < AREA;
        }

        /** Above the area, out of every scenario's way. */
        private void park() {
            player.setPos(Vec3.atLowerCornerOf(origin).add(AREA / 2.0, AREA + 1, AREA / 2.0));
            player.setDeltaMovement(Vec3.ZERO);
        }

        private void look(JsonObject step) {
            float yaw = step.has("yaw") ? step.get("yaw").getAsFloat() : 0;
            float pitch = step.has("pitch") ? step.get("pitch").getAsFloat() : 0;
            player.setYRot(yaw);
            player.setYHeadRot(yaw);
            player.setXRot(pitch);
        }

        // Steps

        private void perform(JsonObject step, String where) {
            switch (step.get("step").getAsString()) {
                case "place" -> {
                    look(step);
                    Item held = item(step.get("block").getAsString(), where);
                    if (held instanceof BucketItem) {
                        pour(step, new ItemStack(held));
                    } else {
                        click(step, new ItemStack(held, 64));
                    }
                }
                case "use" -> {
                    look(step);
                    click(step, step.has("item") ? new ItemStack(item(step.get("item").getAsString(), where)) : ItemStack.EMPTY);
                }
                case "step_on" -> {
                    BlockPos at = abs(step.getAsJsonArray("pos"));
                    BlockState state = level.getBlockState(at);
                    if (state.getBlock() instanceof BasePressurePlateBlock) {
                        player.setPos(Vec3.atBottomCenterOf(at));
                        state.entityInside(level, at, player, InsideBlockEffectApplier.NOOP, true);
                    } else {
                        player.setPos(Vec3.atBottomCenterOf(at.above()));
                        state.getBlock().stepOn(level, at, state, player);
                    }
                    park();
                }
                case "break" -> player.gameMode.destroyBlock(abs(step.getAsJsonArray("pos")));
                case "command" -> command(step.get("command").getAsString(),
                        step.has("as") && step.get("as").getAsString().equals("player"));
                case "hit" -> hit(step, where);
                case "hold" -> player.setItemInHand(
                        step.has("hand") && step.get("hand").getAsString().equals("off") ? InteractionHand.OFF_HAND : InteractionHand.MAIN_HAND,
                        step.has("item") ? new ItemStack(item(step.get("item").getAsString(), where)) : ItemStack.EMPTY);
                case "wear" -> {
                    if (step.has("item")) {
                        ItemStack stack = new ItemStack(item(step.get("item").getAsString(), where));
                        player.setItemSlot(player.getEquipmentSlotForItem(stack), stack);
                    } else {
                        player.setItemSlot(EquipmentSlot.byName(step.get("slot").getAsString()), ItemStack.EMPTY);
                    }
                }
                case "stand" -> {
                    standing = true;
                    player.setPos(Vec3.atBottomCenterOf(abs(step.getAsJsonArray("pos"))));
                    player.setDeltaMovement(Vec3.ZERO);
                }
                case "give" -> player.getInventory().add(new ItemStack(item(step.get("item").getAsString(), where), step.get("count").getAsInt()));
                case "click" -> {
                    AbstractContainerMenu menu = openMenu(where);
                    boolean shift = step.has("shift") && step.get("shift").getAsBoolean();
                    int button = step.has("button") && step.get("button").getAsString().equals("right") ? 1 : 0;
                    menu.clicked(menuSlot(menu, step.get("where").getAsString(), step.get("slot"), where), button,
                            shift ? ContainerInput.QUICK_MOVE : ContainerInput.PICKUP, player);
                    menu.broadcastChanges();
                }
                case "close" -> player.closeContainer();
                case "age" -> age();
                default -> throw new IllegalStateException(where + ": unknown step");
            }
        }

        /**
         * One of the game's commands (B744), run as the server at scenario position 0, 0, 0 (the area's corner, one block
         * up), quietly, as Try it runs it at the same place. With {@code "as": "player"} (B882) the mock player is the
         * command's {@code @s}, still at that place and with the server's permission, so {@code clear @s} and
         * {@code item replace entity @s} reach this test's player and never another test's.
         */
        private void command(String command, boolean asPlayer) {
            CommandSourceStack source = level.getServer().createCommandSourceStack()
                    .withLevel(level)
                    .withPosition(Vec3.atLowerCornerOf(origin.above()))
                    .withSuppressedOutput();
            if (asPlayer) {
                source = source.withEntity(player);
            }
            level.getServer().getCommands().performPrefixedCommand(source, command);
        }

        /**
         * A hit as the network handler hands one over, with what the main hand holds: a weapon is taken with {@code hold}
         * a tick or more before, since its attack damage applies only once a tick has seen it in the hand.
         */
        private void hit(JsonObject step, String where) {
            Entity mob = mob(step.get("entity").getAsString());
            if (mob == null) {
                throw new IllegalStateException(where + ": no " + step.get("entity").getAsString() + " to hit");
            }
            player.attack(mob);
        }

        /** The first entity of {@code type} in or near the area (a knocked-back mob may leave it a little). */
        private Entity mob(String type) {
            AABB box = new AABB(Vec3.atLowerCornerOf(origin), Vec3.atLowerCornerOf(origin).add(AREA, AREA, AREA)).inflate(4);
            List<Entity> found = level.getEntitiesOfClass(Entity.class, box,
                    e -> BuiltInRegistries.ENTITY_TYPE.getKey(e.getType()).toString().equals(type) && !e.isRemoved());
            return found.isEmpty() ? null : found.getFirst();
        }

        private AbstractContainerMenu openMenu(String where) {
            AbstractContainerMenu menu = player.containerMenu;
            if (menu == player.inventoryMenu) {
                throw new IllegalStateException(where + ": no screen is open");
            }
            return menu;
        }

        /**
         * The menu slot of a scenario slot: a crafting menu's result is 0 and its grid 1 to 9, a furnace's (or a machine
         * in its layout) result is its output, 2; any other screen's slots are its own first; the hotbar is the menu's
         * last nine.
         */
        private static int menuSlot(AbstractContainerMenu menu, String where, JsonElement slot, String step) {
            if (where.equals("hotbar")) {
                return menu.slots.size() - 9 + slot.getAsInt();
            }
            boolean crafting = menu instanceof AbstractCraftingMenu;
            if (slot.isJsonPrimitive() && slot.getAsJsonPrimitive().isString()) {
                if (crafting) {
                    return 0;
                }
                if (menu instanceof AbstractFurnaceMenu) {
                    return 2;
                }
                throw new IllegalStateException(step + ": this screen has no result slot");
            }
            return crafting ? slot.getAsInt() + 1 : slot.getAsInt();
        }

        /** Every ageing block of the area gets one random tick whose rolls all pass, lowest first. */
        private void age() {
            List<BlockPos> ageing = new ArrayList<>();
            for (BlockPos at : BlockPos.betweenClosed(origin, origin.offset(AREA - 1, AREA - 1, AREA - 1))) {
                BlockState state = level.getBlockState(at);
                if (state.getBlock() instanceof Weathering.Ageing && state.isRandomlyTicking()) {
                    ageing.add(at.immutable());
                }
            }
            ageing.sort(Comparator.comparingInt((BlockPos at) -> at.getY()).thenComparingInt(at -> at.getZ()).thenComparingInt(at -> at.getX()));
            for (BlockPos at : ageing) {
                BlockState state = level.getBlockState(at);
                if (state.getBlock() instanceof Weathering.Ageing && state.isRandomlyTicking()) {
                    state.randomTick(level, at, new Always());
                }
            }
        }

        private static Item item(String name, String where) {
            Identifier id = Identifier.parse(name);
            Item item = BuiltInRegistries.ITEM.getValue(id);
            if (item == Items.AIR) {
                throw new IllegalStateException(where + ": no item " + id);
            }
            return item;
        }

        /** A right-click with {@code stack} in the main hand, as the network handler hands it over. */
        private void click(JsonObject step, ItemStack stack) {
            BlockPos at = abs(step.getAsJsonArray("pos"));
            Direction face = face(step.has("face") ? step.get("face").getAsString() : "up");
            Vec3 hit;
            if (step.has("hit")) {
                JsonArray h = step.getAsJsonArray("hit");
                hit = Vec3.atLowerCornerOf(at).add(h.get(0).getAsDouble(), h.get(1).getAsDouble(), h.get(2).getAsDouble());
            } else {
                hit = Vec3.atCenterOf(at).add(face.getStepX() * 0.5, face.getStepY() * 0.5, face.getStepZ() * 0.5);
            }
            ItemStack held = player.getMainHandItem();
            player.setItemInHand(InteractionHand.MAIN_HAND, stack);
            player.gameMode.useItemOn(player, level, stack, InteractionHand.MAIN_HAND, new BlockHitResult(hit, face, at, false));
            player.setItemInHand(InteractionHand.MAIN_HAND, held);
        }

        /**
         * A bucket poured as the game pours it (B541): its own use, which aims from the player's eye, so the player stands
         * one and a half blocks out from the clicked face and looks at the hit point, then goes back out of the way.
         */
        private void pour(JsonObject step, ItemStack stack) {
            BlockPos at = abs(step.getAsJsonArray("pos"));
            Direction face = face(step.has("face") ? step.get("face").getAsString() : "up");
            Vec3 hit;
            if (step.has("hit")) {
                JsonArray h = step.getAsJsonArray("hit");
                hit = Vec3.atLowerCornerOf(at).add(h.get(0).getAsDouble(), h.get(1).getAsDouble(), h.get(2).getAsDouble());
            } else {
                hit = Vec3.atCenterOf(at).add(face.getStepX() * 0.5, face.getStepY() * 0.5, face.getStepZ() * 0.5);
            }
            Vec3 eye = hit.add(face.getStepX() * 1.5, face.getStepY() * 1.5, face.getStepZ() * 1.5);
            Vec3 to = hit.subtract(eye);
            float yaw = (float) (Math.toDegrees(Math.atan2(to.z, to.x)) - 90.0);
            float pitch = (float) -Math.toDegrees(Math.atan2(to.y, Math.sqrt(to.x * to.x + to.z * to.z)));
            player.setPos(eye.x, eye.y - player.getEyeHeight(), eye.z);
            player.setYRot(yaw);
            player.setYHeadRot(yaw);
            player.setXRot(pitch);
            ItemStack held = player.getMainHandItem();
            player.setItemInHand(InteractionHand.MAIN_HAND, stack);
            player.gameMode.useItem(player, level, stack, InteractionHand.MAIN_HAND);
            player.setItemInHand(InteractionHand.MAIN_HAND, held);
            park();
        }

        private static Direction face(String name) {
            return switch (name) {
                case "down" -> Direction.DOWN;
                case "up" -> Direction.UP;
                case "north" -> Direction.NORTH;
                case "south" -> Direction.SOUTH;
                case "west" -> Direction.WEST;
                case "east" -> Direction.EAST;
                default -> throw new IllegalArgumentException("unknown face " + name);
            };
        }

        // Expectations

        private void expect(JsonObject step, String where) {
            if (!step.has("expect")) {
                return;
            }
            JsonObject expect = step.getAsJsonObject("expect");
            if (expect.has("blocks")) {
                for (JsonElement entry : expect.getAsJsonArray("blocks")) {
                    JsonObject block = entry.getAsJsonObject();
                    BlockPos at = abs(block.getAsJsonArray("pos"));
                    String wanted = block.get("state").getAsString();
                    String actual = describe(level.getBlockState(at), wanted);
                    if (updating()) {
                        block.addProperty("state", actual);
                    } else if (!actual.equals(wanted)) {
                        problems.add(where + ": block at " + block.get("pos") + " expected " + wanted + ", got " + actual);
                    }
                }
            }
            if (expect.has("shapes")) {
                for (JsonElement entry : expect.getAsJsonArray("shapes")) {
                    JsonObject shape = entry.getAsJsonObject();
                    BlockPos at = abs(shape.getAsJsonArray("pos"));
                    BlockState state = level.getBlockState(at);
                    JsonElement outline = bounds(state.getShape(level, at, CollisionContext.empty()));
                    JsonElement collision = bounds(state.getCollisionShape(level, at, CollisionContext.empty()));
                    if (updating()) {
                        shape.add("outline", outline);
                        shape.add("collision", collision);
                    } else {
                        compareBounds(where, shape, "outline", outline);
                        compareBounds(where, shape, "collision", collision);
                    }
                }
            }
            if (expect.has("light")) {
                for (JsonElement entry : expect.getAsJsonArray("light")) {
                    JsonObject cell = entry.getAsJsonObject();
                    BlockPos at = abs(cell.getAsJsonArray("pos"));
                    int block = level.getBrightness(LightLayer.BLOCK, at);
                    int sky = level.getBrightness(LightLayer.SKY, at);
                    if (updating()) {
                        cell.addProperty("block", block);
                        cell.addProperty("sky", sky);
                    } else if (block != cell.get("block").getAsInt() || sky != cell.get("sky").getAsInt()) {
                        problems.add(where + ": light at " + cell.get("pos") + " expected block " + cell.get("block") + " and sky "
                                + cell.get("sky") + ", got " + block + " and " + sky);
                    }
                }
            }
            if (expect.has("mobs")) {
                for (JsonElement entry : expect.getAsJsonArray("mobs")) {
                    JsonObject mob = entry.getAsJsonObject();
                    Entity found = mob(mob.get("entity").getAsString());
                    JsonElement health = found instanceof LivingEntity living ? CompactJson.number(living.getHealth()) : JsonNull.INSTANCE;
                    JsonElement wanted = mob.has("health") ? mob.get("health") : JsonNull.INSTANCE;
                    boolean same = wanted.isJsonNull() || health.isJsonNull()
                            ? wanted.isJsonNull() == health.isJsonNull()
                            : Math.abs(wanted.getAsDouble() - health.getAsDouble()) < 1e-3;
                    if (updating()) {
                        mob.add("health", health);
                    } else if (!same) {
                        problems.add(where + ": " + mob.get("entity").getAsString() + "'s health expected " + wanted + ", got " + health);
                    }
                }
            }
            if (expect.has("items")) {
                for (JsonElement entry : expect.getAsJsonArray("items")) {
                    JsonObject slot = entry.getAsJsonObject();
                    BlockEntity entity = level.getBlockEntity(abs(slot.getAsJsonArray("pos")));
                    ItemStack stack = entity instanceof Container container ? container.getItem(slot.get("slot").getAsInt()) : ItemStack.EMPTY;
                    compareSlot(where, "slot " + slot.get("slot") + " at " + slot.get("pos"), slot, stack);
                }
            }
            if (expect.has("screen")) {
                AbstractContainerMenu menu = openMenu(where);
                for (JsonElement entry : expect.getAsJsonArray("screen")) {
                    JsonObject slot = entry.getAsJsonObject();
                    ItemStack stack = menu.getSlot(menuSlot(menu, "screen", slot.get("slot"), where)).getItem();
                    compareSlot(where, "screen slot " + slot.get("slot"), slot, stack);
                }
            }
            if (expect.has("hotbar")) {
                for (JsonElement entry : expect.getAsJsonArray("hotbar")) {
                    JsonObject slot = entry.getAsJsonObject();
                    compareSlot(where, "hotbar slot " + slot.get("slot"), slot, player.getInventory().getItem(slot.get("slot").getAsInt()));
                }
            }
            if (expect.has("fired")) {
                for (JsonElement entry : expect.getAsJsonArray("fired")) {
                    JsonObject fired = entry.getAsJsonObject();
                    List<Long> times = firings.getOrDefault(fired.get("owner").getAsString() + " " + fired.get("event").getAsString(), List.of());
                    JsonArray gaps = new JsonArray();
                    for (int i = 1; i < times.size(); i++) {
                        gaps.add(times.get(i) - times.get(i - 1));
                    }
                    if (updating()) {
                        fired.addProperty("count", times.size());
                        fired.add("gaps", gaps);
                    } else if (times.size() != fired.get("count").getAsInt() || !gaps.equals(fired.getAsJsonArray("gaps"))) {
                        problems.add(where + ": " + fired.get("owner").getAsString() + "'s " + fired.get("event").getAsString() + " expected "
                                + fired.get("count") + " firings " + CompactJson.inline(fired.get("gaps")) + " apart, got " + times.size() + " "
                                + CompactJson.inline(gaps) + " apart");
                    }
                }
            }
            if (expect.has("dimension")) {
                String dimension = player.level().dimension().identifier().toString();
                if (updating()) {
                    expect.addProperty("dimension", dimension);
                } else if (!dimension.equals(expect.get("dimension").getAsString())) {
                    problems.add(where + ": dimension expected " + expect.get("dimension").getAsString() + ", got " + dimension);
                }
            }
        }

        /** A slot as the scenarios write it: {@code minecraft:air} and 0 for an empty one. */
        private void compareSlot(String where, String what, JsonObject slot, ItemStack stack) {
            String item = stack.isEmpty() ? "minecraft:air" : BuiltInRegistries.ITEM.getKey(stack.getItem()).toString();
            int count = stack.isEmpty() ? 0 : stack.getCount();
            if (updating()) {
                slot.addProperty("item", item);
                slot.addProperty("count", count);
            } else if (!item.equals(slot.get("item").getAsString()) || count != slot.get("count").getAsInt()) {
                problems.add(where + ": " + what + " expected " + slot.get("item").getAsString() + " " + slot.get("count") + ", got " + item
                        + " " + count);
            }
        }

        private void compareBounds(String where, JsonObject shape, String key, JsonElement actual) {
            JsonElement wanted = shape.has(key) ? shape.get(key) : JsonNull.INSTANCE;
            boolean same = wanted.isJsonNull() == actual.isJsonNull();
            if (same && !wanted.isJsonNull()) {
                JsonArray a = wanted.getAsJsonArray();
                JsonArray b = actual.getAsJsonArray();
                for (int i = 0; i < 6; i++) {
                    same &= a.size() == 6 && Math.abs(a.get(i).getAsDouble() - b.get(i).getAsDouble()) < EPS;
                }
            }
            if (!same) {
                problems.add(where + ": " + key + " at " + shape.get("pos") + " expected " + CompactJson.inline(wanted) + ", got "
                        + CompactJson.inline(actual));
            }
        }

        /** The bounds of a shape in pixels, or null for an empty shape. */
        private static JsonElement bounds(VoxelShape shape) {
            if (shape.isEmpty()) {
                return JsonNull.INSTANCE;
            }
            AABB box = shape.bounds();
            JsonArray out = new JsonArray();
            for (double v : new double[] {box.minX, box.minY, box.minZ, box.maxX, box.maxY, box.maxZ}) {
                out.add(CompactJson.number(v * 16));
            }
            return out;
        }

        /**
         * A state as {@code namespace:path[a=1,b=2]} with the properties {@code like} lists, in its order; any air is
         * {@code minecraft:air}. A listed property the state does not have reads {@code ?}.
         */
        private static String describe(BlockState state, String like) {
            if (state.isAir()) {
                return "minecraft:air";
            }
            String id = BuiltInRegistries.BLOCK.getKey(state.getBlock()).toString();
            int open = like.indexOf('[');
            if (open < 0) {
                return id;
            }
            Map<String, String> values = new LinkedHashMap<>();
            for (Property<?> property : state.getProperties()) {
                values.put(property.getName(), valueName(state, property));
            }
            List<String> parts = new ArrayList<>();
            for (String pair : like.substring(open + 1, like.length() - 1).split(",")) {
                String key = pair.substring(0, pair.indexOf('='));
                parts.add(key + "=" + values.getOrDefault(key, "?"));
            }
            return id + "[" + String.join(",", parts) + "]";
        }

        private static <T extends Comparable<T>> String valueName(BlockState state, Property<T> property) {
            return property.getName(state.getValue(property));
        }

        // Runtime events of this area's sim_parity blocks

        @Override
        public void onEvent(Identifier owner, Identifier event, int depth, EventContext ctx) {
            if (!owner.getNamespace().equals(NS) || ctx.base() == null || !inArea(ctx.base())) {
                return;
            }
            if (firedNames.contains(event.toString())) {
                firings.computeIfAbsent(owner + " " + event, k -> new ArrayList<>()).add(level.getGameTime());
                return;
            }
            JsonObject entry = new JsonObject();
            entry.addProperty("owner", owner.toString());
            entry.addProperty("event", event.toString());
            entry.addProperty("depth", depth);
            entry.add("pos", scenarioPos(ctx.base()));
            events.add(entry);
        }

        @Override
        public void onAction(Identifier owner, Identifier event, Action action, EventContext ctx) {
            if (!owner.getNamespace().equals(NS) || ctx.base() == null || !inArea(ctx.base()) || firedNames.contains(event.toString())) {
                return;
            }
            JsonObject entry = new JsonObject();
            entry.addProperty("event", event.toString());
            entry.addProperty("type", action.type().serialName);
            actions.add(entry);
        }
    }

    /**
     * The file's JSON layout: two-space indents, and an array or object on one line when it fits in 150 columns.
     * Rewriting an unchanged file gives the same text.
     */
    static final class CompactJson {
        private static final int WIDTH = 150;

        private CompactJson() {}

        static JsonPrimitive number(double value) {
            double rounded = Math.round(value * 10000) / 10000.0;
            if (rounded == Math.rint(rounded)) {
                return new JsonPrimitive((long) rounded);
            }
            return new JsonPrimitive(rounded);
        }

        static String write(JsonElement element) {
            StringBuilder out = new StringBuilder();
            write(element, 0, 0, out);
            return out.toString();
        }

        /** One line. */
        static String inline(JsonElement element) {
            if (element == null || element.isJsonNull()) {
                return "null";
            }
            if (element.isJsonPrimitive()) {
                return primitive(element.getAsJsonPrimitive());
            }
            List<String> parts = new ArrayList<>();
            if (element.isJsonArray()) {
                element.getAsJsonArray().forEach(e -> parts.add(inline(e)));
                return "[" + String.join(", ", parts) + "]";
            }
            for (Map.Entry<String, JsonElement> e : element.getAsJsonObject().entrySet()) {
                parts.add(quote(e.getKey()) + ": " + inline(e.getValue()));
            }
            return "{" + String.join(", ", parts) + "}";
        }

        private static void write(JsonElement element, int indent, int used, StringBuilder out) {
            String line = inline(element);
            boolean container = element.isJsonArray() || element.isJsonObject();
            boolean empty = (element.isJsonArray() && element.getAsJsonArray().isEmpty())
                    || (element.isJsonObject() && element.getAsJsonObject().isEmpty());
            if (!container || empty || indent > 0 && used + line.length() <= WIDTH) {
                out.append(line);
                return;
            }
            String inner = " ".repeat(indent + 2);
            if (element.isJsonArray()) {
                out.append("[\n");
                JsonArray array = element.getAsJsonArray();
                for (int i = 0; i < array.size(); i++) {
                    out.append(inner);
                    write(array.get(i), indent + 2, inner.length(), out);
                    out.append(i + 1 < array.size() ? ",\n" : "\n");
                }
                out.append(" ".repeat(indent)).append(']');
                return;
            }
            out.append("{\n");
            List<Map.Entry<String, JsonElement>> entries = new ArrayList<>(element.getAsJsonObject().entrySet());
            for (int i = 0; i < entries.size(); i++) {
                String key = quote(entries.get(i).getKey()) + ": ";
                out.append(inner).append(key);
                write(entries.get(i).getValue(), indent + 2, inner.length() + key.length(), out);
                out.append(i + 1 < entries.size() ? ",\n" : "\n");
            }
            out.append(" ".repeat(indent)).append('}');
        }

        private static String primitive(JsonPrimitive primitive) {
            if (primitive.isString()) {
                return quote(primitive.getAsString());
            }
            if (primitive.isNumber()) {
                Number n = primitive.getAsNumber();
                double d = n.doubleValue();
                return d == Math.rint(d) && Math.abs(d) < 1e15 ? Long.toString((long) d) : Double.toString(d);
            }
            return primitive.toString();
        }

        private static String quote(String text) {
            StringBuilder out = new StringBuilder("\"");
            for (char c : text.toCharArray()) {
                switch (c) {
                    case '"' -> out.append("\\\"");
                    case '\\' -> out.append("\\\\");
                    case '\n' -> out.append("\\n");
                    default -> {
                        if (c < 0x20) {
                            out.append(String.format("\\u%04x", (int) c));
                        } else {
                            out.append(c);
                        }
                    }
                }
            }
            return out.append('"').toString();
        }
    }
}
