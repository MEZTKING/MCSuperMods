package dev.mcsupermods.runtime.registry.machine;

import dev.mcsupermods.runtime.components.BlockComponents;
import dev.mcsupermods.runtime.components.BlockComponents.MachinePower;
import dev.mcsupermods.runtime.events.EventContext;
import dev.mcsupermods.runtime.events.EventRunner;
import dev.mcsupermods.runtime.registry.MsmBlock;
import dev.mcsupermods.runtime.registry.container.MsmContainerBlock;
import dev.mcsupermods.runtime.registry.display.DisplaySync;
import dev.mcsupermods.runtime.registry.screen.MsmScreens;
import java.util.List;
import java.util.Optional;
import java.util.stream.IntStream;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.HolderGetter;
import net.minecraft.core.HolderLookup;
import net.minecraft.core.NonNullList;
import net.minecraft.core.component.DataComponents;
import net.minecraft.nbt.CompoundTag;
import net.minecraft.network.chat.Component;
import net.minecraft.network.protocol.Packet;
import net.minecraft.network.protocol.game.ClientGamePacketListener;
import net.minecraft.network.protocol.game.ClientboundBlockEntityDataPacket;
import net.minecraft.resources.Identifier;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.util.Mth;
import net.minecraft.util.RandomSource;
import net.minecraft.world.ContainerHelper;
import net.minecraft.world.Containers;
import net.minecraft.world.MenuProvider;
import net.minecraft.world.WorldlyContainer;
import net.minecraft.world.entity.ExperienceOrb;
import net.minecraft.world.entity.player.Inventory;
import net.minecraft.world.inventory.AbstractContainerMenu;
import net.minecraft.world.inventory.ContainerData;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.ItemStackTemplate;
import net.minecraft.world.item.Items;
import net.minecraft.world.item.component.CookingFuel;
import net.minecraft.world.item.crafting.RecipeManager;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.entity.BaseContainerBlockEntity;
import net.minecraft.world.level.block.entity.BlockEntityType;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.storage.ValueInput;
import net.minecraft.world.level.storage.ValueOutput;
import net.minecraft.world.level.storage.loot.providers.number.floats.ResolvableFloat;
import net.minecraft.world.level.storage.loot.providers.number.ints.ResolvableInt;
import net.minecraft.world.phys.Vec3;

/**
 * The block entity of an {@code msm:machine} block (ADR 0075 D3, ADR 0142 D3): the slots of its {@link MachineLayout}
 * (without a screen of its own the furnace's three, input 0, fuel 1, output 2; with one, up to four inputs, the fuel slot
 * with {@code power: fuel} and up to four outputs) in {@link ContainerHelper}'s {@code Items} shape, a server-only ticker
 * ({@link #serverTick}), the furnace's four menu values ({@link MachineData}) and a vanilla furnace, blast furnace or
 * smoker screen ({@link MsmFurnaceMenu}) or the machine's own screen ({@code registry.screen.MsmScreens}). Written for MSM
 * after the furnace's rules; it does not extend {@code AbstractFurnaceBlockEntity}.
 *
 * <ul>
 *   <li>Recipes: the machine's {@code recipe_types} in order ({@link MachineRecipes#lookups}); a lookup runs only when
 *       an input stack (item, components or count) or the server's recipe manager (a {@code /reload}) changed, through
 *       vanilla's cached check. Matching is shapeless over the input slots ({@link MsmMachineRecipe#assign}).
 *   <li>Power: {@code fuel} burns {@code minecraft:cooking_fuel} items as a furnace (burn time and the fuel's speed
 *       multiplier); {@code redstone} works while {@code level.hasNeighborSignal(pos)}; {@code always} whenever it has a
 *       matching input. A recipe takes {@code ceil(time / (speed x fuel speed))} ticks; progress cools down by 2 a tick
 *       while unpowered, as a furnace's.
 *   <li>A result goes into the first output slot that holds it, else the first empty one. The machine waits when the main
 *       result does not fit; a byproduct (a later result) that does not fit is lost (ADR 0142 D3). Chances are rolled with
 *       the level's random. Each output stores its experience (saved), {@code on_finish} fires once per output and
 *       {@code on_start} when a recipe starts, at the block with no actor.
 *   <li>{@code lit} (fuel: burning; otherwise: working) is set only when it changes; the light follows it
 *       ({@code lit_light}, set up by {@code MsmContainerBlock}).
 *   <li>Hoppers (D5): the top reaches the inputs in order, the sides the fuel (only with {@code power: fuel}), the bottom
 *       the outputs and an empty bucket in the fuel slot; none with {@code hoppers: false}.
 *   <li>Experience (D6) is paid to a player taking from the menu's output slot ({@link MsmMachineResultSlot}) or dropped
 *       as orbs when the block is removed, with the contents.
 *   <li>Displays (ADR 0142 D4): when the block's {@code msm:display} shows items, the update tag carries the shown slots
 *       and nothing else, and a change to a shown slot (from a menu, a hopper or the tick) sends it ({@link DisplaySync});
 *       otherwise nothing is sent, as before.
 * </ul>
 */
public class MsmMachineBlockEntity extends BaseContainerBlockEntity implements WorldlyContainer {
    /** The input slot of a machine without a screen of its own (the furnace's layout). */
    public static final int INPUT = 0;
    /** The fuel slot of a machine without a screen of its own. */
    public static final int FUEL = 1;
    /** The output slot of a machine without a screen of its own. */
    public static final int OUTPUT = 2;
    private static final int[] NO_SLOTS = {};

    private final Identifier machineId;
    private final BlockComponents.Machine spec;
    private final MachineLayout layout;
    private final int[] slotsUp;
    private final int[] slotsDown;
    private final int[] slotsSides;
    private final ContainerData data = new MachineData(this);
    private NonNullList<ItemStack> items;
    private int litTime;
    private int litDuration;
    private float fuelSpeed = 1.0f;
    private int progress;
    private int totalTime;
    private float experience;
    private boolean working;
    private int lastSignal;

    // The furnace's lookup rule: only when the input or the recipe manager changed.
    private List<MachineRecipes.Lookup> lookups;
    /** The shown slots' sync (ADR 0142 D4), or {@code null} when the block shows no items. */
    private final DisplaySync display;
    private RecipeManager lastManager;
    private List<ItemStack> lastInputs = List.of();
    private Optional<MachineRecipes.Match> current = Optional.empty();

    public MsmMachineBlockEntity(BlockEntityType<?> type, BlockPos pos, BlockState state, Identifier machineId,
            BlockComponents.Machine spec) {
        super(type, pos, state);
        this.machineId = machineId;
        this.spec = spec;
        this.layout = MsmScreens.machineLayout(spec);
        this.items = NonNullList.withSize(layout.size(), ItemStack.EMPTY);
        this.slotsUp = layout.inputSlots();
        this.slotsDown = IntStream.concat(IntStream.of(layout.outputSlots()), IntStream.of(layout.fuelSlot()).filter(i -> i >= 0)).toArray();
        this.slotsSides = layout.fuel() ? new int[] {layout.fuelSlot()} : NO_SLOTS;
        this.display = DisplaySync.of(state);
    }

    /** The machine settings of the block. */
    public BlockComponents.Machine spec() {
        return spec;
    }

    /** The machine's slots. */
    public MachineLayout layout() {
        return layout;
    }

    /** The menu values (the furnace's four), for a menu of the machine. */
    public ContainerData menuData() {
        return data;
    }

    /** Ticks of the current recipe done; 0 while idle. */
    public int progress() {
        return progress;
    }

    /** Ticks the current (or last) recipe takes at this machine's speed. */
    public int totalTime() {
        return totalTime;
    }

    /** Whether the machine advanced a recipe on its last tick. */
    public boolean working() {
        return working;
    }

    /** Fuel ticks left ({@code power: fuel}). */
    public int litTime() {
        return litTime;
    }

    /** Experience stored by outputs not yet paid out. */
    public float storedExperience() {
        return experience;
    }

    int litTimeForMenu() {
        return spec.power() == MachinePower.FUEL ? litTime : working ? 1 : 0;
    }

    int litDurationForMenu() {
        return spec.power() == MachinePower.FUEL ? litDuration : 1;
    }

    // Saving

    @Override
    protected void loadAdditional(ValueInput input) {
        super.loadAdditional(input);
        items = NonNullList.withSize(getContainerSize(), ItemStack.EMPTY);
        ContainerHelper.loadAllItems(input, items);
        litTime = input.getIntOr("lit_time_remaining", 0);
        litDuration = input.getIntOr("lit_total_time", 0);
        fuelSpeed = input.getFloatOr("fuel_speed", 1.0f);
        progress = input.getIntOr("cooking_time_spent", 0);
        totalTime = input.getIntOr("cooking_total_time", 0);
        experience = input.getFloatOr("experience", 0.0f);
        lastManager = null; // look the recipe up again
    }

    @Override
    protected void saveAdditional(ValueOutput output) {
        super.saveAdditional(output);
        ContainerHelper.saveAllItems(output, items);
        output.putInt("lit_time_remaining", litTime);
        output.putInt("lit_total_time", litDuration);
        output.putFloat("fuel_speed", fuelSpeed);
        output.putInt("cooking_time_spent", progress);
        output.putInt("cooking_total_time", totalTime);
        output.putFloat("experience", experience);
    }

    // Container

    @Override
    public int getContainerSize() {
        return layout.size();
    }

    // Displays (ADR 0142 D4): the shown slots reach the players near the block.

    @Override
    public void setChanged() {
        super.setChanged();
        if (display != null) {
            display.changed(this, this);
        }
    }

    /**
     * The update tag: the shown slots when the block shows any. The game's own method takes a
     * {@code HolderLookup.Provider} on 26.3 (this one overrides it there) and a {@code HolderGetter.Provider} on 26.4 (the
     * overload below overrides it there and hands its registries, always a lookup in the game, to this one; B1211).
     */
    public CompoundTag getUpdateTag(HolderLookup.Provider registries) {
        return display == null ? super.getUpdateTag(registries) : display.updateTag(this, registries);
    }

    /** 26.4's update tag (see {@link #getUpdateTag(HolderLookup.Provider)}); never called by 26.3. */
    public CompoundTag getUpdateTag(HolderGetter.Provider registries) {
        return registries instanceof HolderLookup.Provider lookup ? getUpdateTag(lookup) : new CompoundTag();
    }

    @Override
    public Packet<ClientGamePacketListener> getUpdatePacket() {
        return display == null ? super.getUpdatePacket() : ClientboundBlockEntityDataPacket.create(this);
    }

    @Override
    protected NonNullList<ItemStack> getItems() {
        return items;
    }

    @Override
    protected void setItems(NonNullList<ItemStack> items) {
        this.items = items;
    }

    /** A different item in an input slot restarts the recipe, as in a furnace. */
    @Override
    public void setItem(int slot, ItemStack stack) {
        boolean input = layout.isInput(slot);
        boolean sameInput = input && !stack.isEmpty() && ItemStack.isSameItemSameComponents(items.get(slot), stack);
        super.setItem(slot, stack);
        if (input && !sameInput && progress != 0) {
            progress = 0;
            setChanged();
        }
    }

    @Override
    protected Component getDefaultName() {
        return Component.translatable(getBlockState().getBlock().getDescriptionId());
    }

    @Override
    protected AbstractContainerMenu createMenu(int containerId, Inventory inventory) {
        return MsmScreens.machineMenu(this, containerId, inventory)
                .orElseGet(() -> MsmFurnaceMenu.create(spec.menu(machineId), containerId, inventory, this, data));
    }

    /** What the block opens: this block entity, or with a screen of its own a provider that also sends the screen. */
    public MenuProvider menuProvider() {
        return MsmScreens.provider(this);
    }

    /** Whether the fuel slot takes {@code stack}: a {@code cooking_fuel} item, and only with {@code power: fuel}. */
    public boolean isFuel(ItemStack stack) {
        return spec.power() == MachinePower.FUEL && stack.has(DataComponents.COOKING_FUEL);
    }

    /** Whether any recipe of the machine's types takes {@code stack} (shift-click into an input slot); server only. */
    public boolean canProcess(ItemStack stack) {
        if (!(getLevel() instanceof ServerLevel server) || stack.isEmpty()) {
            return false;
        }
        for (MachineRecipes.Lookup lookup : lookups()) {
            if (lookup.accepts(stack, server)) {
                return true;
            }
        }
        return false;
    }

    // Hoppers (D5)

    @Override
    public boolean canPlaceItem(int slot, ItemStack stack) {
        if (layout.isOutput(slot)) {
            return false;
        }
        if (slot == layout.fuelSlot()) {
            return spec.power() == MachinePower.FUEL && (isFuel(stack) || stack.is(Items.BUCKET) && !items.get(slot).is(Items.BUCKET));
        }
        return true;
    }

    @Override
    public int[] getSlotsForFace(Direction side) {
        if (!spec.hoppers()) {
            return NO_SLOTS;
        }
        return switch (side) {
            case UP -> slotsUp;
            case DOWN -> slotsDown;
            default -> spec.power() == MachinePower.FUEL ? slotsSides : NO_SLOTS;
        };
    }

    @Override
    public boolean canPlaceItemThroughFace(int slot, ItemStack stack, Direction side) {
        return spec.hoppers() && canPlaceItem(slot, stack);
    }

    @Override
    public boolean canTakeItemThroughFace(int slot, ItemStack stack, Direction side) {
        if (!spec.hoppers()) {
            return false;
        }
        return side != Direction.DOWN || slot != layout.fuelSlot() || stack.is(Items.WATER_BUCKET) || stack.is(Items.BUCKET);
    }

    // Comparators (D5)

    /** The comparator signal of {@code comparator}: the container formula, the progress in fifteenths, or 0. */
    public int comparatorSignal() {
        return switch (spec.comparator()) {
            case CONTENTS -> AbstractContainerMenu.getRedstoneSignalFromContainer(this);
            case PROGRESS -> working && totalTime > 0 ? Mth.ceil(15.0f * progress / totalTime) : 0;
            case NONE -> 0;
        };
    }

    // Experience (D6)

    /** Pays the stored experience to {@code player} as orbs at the player. */
    public void payExperience(ServerPlayer player) {
        if (getLevel() instanceof ServerLevel server) {
            int amount = takeExperience(server.getRandom());
            if (amount > 0) {
                ExperienceOrb.award(server, player.position(), amount);
            }
        }
    }

    /** The whole points of the stored experience, the fraction as a chance of one more, as a furnace pays it. */
    private int takeExperience(RandomSource random) {
        float total = experience;
        if (total <= 0) {
            return 0;
        }
        experience = 0;
        setChanged();
        int whole = Mth.floor(total);
        float fraction = Mth.frac(total);
        return fraction != 0 && random.nextFloat() < fraction ? whole + 1 : whole;
    }

    /** Drops the contents (vanilla's {@code Container} rule) and the stored experience as orbs at the block. */
    @Override
    public void preRemoveSideEffects(BlockPos pos, BlockState state) {
        super.preRemoveSideEffects(pos, state);
        if (getLevel() instanceof ServerLevel server) {
            int amount = takeExperience(server.getRandom());
            if (amount > 0) {
                ExperienceOrb.award(server, Vec3.atCenterOf(pos), amount);
            }
        }
    }

    // The ticker (D3)

    private List<MachineRecipes.Lookup> lookups() {
        if (lookups == null) {
            lookups = MachineRecipes.lookups(machineId, spec.recipeTypes(machineId));
        }
        return lookups;
    }

    /** The input slots' stacks in order. */
    private List<ItemStack> inputs() {
        return IntStream.of(layout.inputSlots()).mapToObj(items::get).toList();
    }

    /** The recipe for the input slots, looked up only when an input or the recipe manager changed. */
    private Optional<MachineRecipes.Match> match(ServerLevel level) {
        List<ItemStack> inputs = inputs();
        RecipeManager manager = level.recipeAccess();
        if (manager != lastManager || !sameStacks(inputs, lastInputs)) {
            lastManager = manager;
            lastInputs = inputs.stream().map(ItemStack::copy).toList();
            current = Optional.empty();
            if (inputs.stream().anyMatch(stack -> !stack.isEmpty())) {
                for (MachineRecipes.Lookup lookup : lookups()) {
                    current = lookup.find(inputs, level);
                    if (current.isPresent()) {
                        break;
                    }
                }
            }
        }
        return current;
    }

    /** Whether every stack of {@code a} matches the one at the same place in {@code b} (item, components and count). */
    private static boolean sameStacks(List<ItemStack> a, List<ItemStack> b) {
        if (a.size() != b.size()) {
            return false;
        }
        for (int i = 0; i < a.size(); i++) {
            if (!ItemStack.matches(a.get(i), b.get(i))) {
                return false;
            }
        }
        return true;
    }

    /**
     * The output slot {@code result} goes into whole: the first that holds it with room, else the first empty one; -1
     * when it fits nowhere.
     */
    private int outputFor(ItemStack result) {
        if (result.isEmpty()) {
            return -1;
        }
        int[] outputs = layout.outputSlots();
        for (int slot : outputs) {
            ItemStack out = items.get(slot);
            if (!out.isEmpty() && ItemStack.isSameItemSameComponents(out, result)
                    && out.getCount() + result.getCount() <= Math.min(getMaxStackSize(), out.getMaxStackSize())) {
                return slot;
            }
        }
        for (int slot : outputs) {
            if (items.get(slot).isEmpty()) {
                return slot;
            }
        }
        return -1;
    }

    /** Whether {@code result} fits into an output slot. */
    private boolean fits(ItemStack result) {
        return outputFor(result) >= 0;
    }

    /** Puts {@code result} into its output slot; a result that fits nowhere is lost. */
    private void putOut(ItemStack result) {
        int slot = outputFor(result);
        if (slot < 0) {
            return;
        }
        ItemStack out = items.get(slot);
        if (out.isEmpty()) {
            items.set(slot, result.copy());
        } else {
            out.grow(result.getCount());
        }
    }

    /** Ticks {@code match} takes here: its time (or {@code default_time}) over the machine's and the fuel's speed. */
    private int totalFor(MachineRecipes.Match match) {
        int time = match.time().orElse(spec.defaultTime());
        float factor = spec.speed() * (spec.power() == MachinePower.FUEL ? fuelSpeed : 1.0f);
        return Math.max(1, Mth.ceil(time / factor));
    }

    /** Burns one fuel item: true when the fuel slot held a fuel. Its crafting remainder replaces it or is dropped. */
    private boolean burnFuel(ServerLevel level, BlockPos pos) {
        int fuelSlot = layout.fuelSlot();
        if (fuelSlot < 0) {
            return false;
        }
        ItemStack fuel = items.get(fuelSlot);
        if (fuel.isEmpty()) {
            return false;
        }
        int burn = ResolvableInt.getFromItem(fuel, DataComponents.COOKING_FUEL, CookingFuel::burnTime, getLootContext(level), 0);
        if (burn <= 0) {
            return false;
        }
        float speed = ResolvableFloat.getFromItem(fuel, DataComponents.COOKING_FUEL, CookingFuel::speedMultiplier,
                getLootContext(level), 1.0f);
        litTime = burn;
        litDuration = burn;
        fuelSpeed = speed > 0 ? speed : 1.0f;
        ItemStackTemplate remainder = fuel.getItem().getCraftingRemainder();
        fuel.shrink(1);
        if (remainder != null) {
            if (fuel.isEmpty()) {
                items.set(fuelSlot, remainder.create());
            } else {
                Containers.dropItemStack(level, pos.getX(), pos.getY(), pos.getZ(), remainder.create());
            }
        }
        return true;
    }

    /** One server tick of the machine (the block's ticker). */
    public void serverTick(ServerLevel level, BlockPos pos, BlockState state) {
        boolean changed = false;
        if (litTime > 0) {
            litTime--;
        }
        Optional<MachineRecipes.Match> match = match(level);
        boolean canRun = match.isPresent() && fits(match.get().result());
        boolean powered = switch (spec.power()) {
            case FUEL -> {
                if (litTime <= 0 && canRun && burnFuel(level, pos)) {
                    changed = true;
                }
                yield litTime > 0;
            }
            case REDSTONE -> level.hasNeighborSignal(pos);
            case ALWAYS -> true;
        };
        working = powered && canRun;
        if (working) {
            MachineRecipes.Match m = match.get();
            int total = totalFor(m);
            if (total != totalTime) {
                if (progress > 0 && totalTime > 0) {
                    progress = Math.min(total - 1, Mth.ceil((float) progress / totalTime * total)); // a faster fuel keeps the share done
                }
                totalTime = total;
            }
            if (progress == 0) {
                fire(level, pos, spec.onStart());
            }
            progress++;
            if (progress >= totalTime) {
                progress = 0;
                finish(level, pos, m);
                changed = true;
            }
        } else if (!canRun) {
            progress = 0;
        } else if (progress > 0) {
            progress = Math.max(0, progress - 2); // unpowered with a recipe under way: cools down as a furnace
        }
        boolean lit = spec.power() == MachinePower.FUEL ? litTime > 0 : working;
        if (state.hasProperty(MsmBlock.LIT) && state.getValue(MsmBlock.LIT) != lit) {
            state = state.setValue(MsmBlock.LIT, lit);
            level.setBlock(pos, state, Block.UPDATE_ALL);
            changed = true;
        }
        if (changed) {
            setChanged(level, pos, state);
        } else if (spec.comparator() == BlockComponents.MachineComparator.PROGRESS) {
            int signal = comparatorSignal();
            if (signal != lastSignal) {
                level.updateNeighbourForOutputSignal(pos, state.getBlock());
            }
        }
        lastSignal = comparatorSignal();
        if (display != null) {
            display.changed(this, this); // the tick changes slots directly (fuel burnt, inputs used, results put out)
        }
    }

    /**
     * Puts the results into the output slots (each with its chance; a byproduct that does not fit is lost), uses the
     * inputs, stores the experience and fires {@code on_finish}.
     */
    private void finish(ServerLevel level, BlockPos pos, MachineRecipes.Match match) {
        List<Boolean> made = MachineMatching.rolls(match.products().stream().map(MachineRecipes.Product::chance).toList(), level.getRandom());
        for (int i = 0; i < made.size(); i++) {
            if (made.get(i)) {
                putOut(match.products().get(i).stack());
            }
        }
        int[] inputs = layout.inputSlots();
        for (MachineRecipes.Use use : match.uses()) {
            items.get(inputs[use.input()]).shrink(use.count());
        }
        experience += match.experience();
        fire(level, pos, spec.onFinish());
    }

    /** Fires {@code event} at the block with no actor (ADR 0075 D3), as a block's random tick trigger. */
    private void fire(ServerLevel level, BlockPos pos, Optional<Identifier> event) {
        if (event.isPresent() && getBlockState().getBlock() instanceof MsmContainerBlock block) {
            EventRunner.fire(block.id(), block.definition().events(), event.get(), EventContext.forBlock(level, pos, null));
        }
    }
}
