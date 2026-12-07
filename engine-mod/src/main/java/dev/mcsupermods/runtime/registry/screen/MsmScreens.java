package dev.mcsupermods.runtime.registry.screen;

import dev.mcsupermods.runtime.MsmRuntime;
import dev.mcsupermods.runtime.components.BlockComponents;
import dev.mcsupermods.runtime.loader.LoadReport;
import dev.mcsupermods.runtime.loader.RawDefinition;
import dev.mcsupermods.runtime.loader.ScreenDefinition;
import dev.mcsupermods.runtime.registry.container.MsmContainerBlock;
import dev.mcsupermods.runtime.registry.container.MsmDoubleChestBlock;
import dev.mcsupermods.runtime.registry.container.MsmStorageBlockEntity;
import dev.mcsupermods.runtime.registry.machine.MachineLayout;
import dev.mcsupermods.runtime.registry.machine.MsmMachineBlockEntity;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import net.fabricmc.fabric.api.menu.v1.ExtendedMenuProvider;
import net.fabricmc.fabric.api.menu.v1.ExtendedMenuType;
import net.minecraft.core.Registry;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.Identifier;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.Container;
import net.minecraft.world.MenuProvider;
import net.minecraft.world.entity.player.Inventory;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.inventory.AbstractContainerMenu;
import net.minecraft.world.inventory.MenuConstructor;
import net.minecraft.world.inventory.SimpleContainerData;
import net.minecraft.world.level.block.Block;

/**
 * Screens of a container's or machine's own (ADR 0142 D2, D3), the server half: the menu type
 * {@code msm_runtime:screen} (Fabric's extended menu type, registered at init on both sides; the menu registry is synced,
 * so a client without it is refused when it joins, B1000 CS1), which blocks use their {@code screen}, and the menus and
 * providers they open.
 *
 * <p>A block uses its screen when the screen was loaded and fits the block ({@link ScreenLayout}); otherwise the problem
 * is a load error and the block opens its vanilla menu as before. A machine's slots ({@link MachineLayout}) are
 * {@code slots}' inputs and outputs and a fuel slot with {@code power: fuel} only when its screen is used; without one
 * it keeps the furnace's three slots, and {@code slots} other than one and one is an error (the furnace menu has three
 * slots). Not supported, each reported: a screen on a {@code none} container (a holder, which opens no menu) and on a
 * double chest (a warning: it opens the vanilla chest menu).
 */
public final class MsmScreens {
    /** The menu type's id. */
    public static final Identifier MENU_ID = Identifier.fromNamespaceAndPath(MsmRuntime.MOD_ID, "screen");

    private static final Map<Object, Resolved> RESOLVED = new ConcurrentHashMap<>();
    private static volatile ExtendedMenuType<MsmScreenMenu, ScreenOpening> menuType;

    private MsmScreens() {}

    /**
     * A screen a block uses.
     *
     * @param screenId the screen definition's id
     * @param screen the definition
     * @param slots the menu's slots
     */
    public record Use(Identifier screenId, ScreenDefinition screen, List<ScreenLayout.MenuSlot> slots) {}

    /** What a block's {@code screen} and {@code slots} come to: the slots of a machine, the screen used, the problems. */
    private record Resolved(MachineLayout layout, Optional<Use> use, List<String> errors, List<String> warnings) {}

    private record MachineKey(Optional<Identifier> screen, BlockComponents.MachineSlots slots, boolean fuel) {}

    private record ContainerKey(Identifier screen, BlockComponents.ContainerLayout layout, int slots) {}

    /** Registers the menu type and checks every project block's {@code screen}; problems join the report. */
    public static LoadReport register(LoadReport report) {
        if (menuType == null) {
            menuType = Registry.register(BuiltInRegistries.MENU, MENU_ID,
                    new ExtendedMenuType<>(MsmScreenMenu::client, ScreenOpening.STREAM_CODEC));
        }
        List<String> errors = new ArrayList<>();
        List<String> warnings = new ArrayList<>();
        Map<Identifier, String> files = new HashMap<>();
        for (RawDefinition raw : report.definitions()) {
            if (raw.kind().equals("block")) {
                files.putIfAbsent(raw.id(), raw.describe());
            }
        }
        int used = 0;
        for (Identifier id : report.blocks()) {
            String file = files.getOrDefault(id, "block " + id);
            Block block = BuiltInRegistries.BLOCK.getValue(id);
            Optional<Resolved> resolved = Optional.empty();
            String component = "";
            if (block instanceof MsmContainerBlock container && container.machine().isPresent()) {
                resolved = Optional.of(machine(container.machine().get()));
                component = "msm:machine";
            } else if (block instanceof MsmContainerBlock container && container.container().isPresent()) {
                resolved = Optional.of(container(container.container().get()));
                component = "msm:container";
            } else if (block instanceof MsmDoubleChestBlock chest && chest.spec().screen().isPresent()) {
                warnings.add(file + ": components: msm:container: screen " + chest.spec().screen().get()
                        + ": a double chest opens the vanilla chest menu; its screen is not used");
            }
            if (resolved.isPresent()) {
                String prefix = file + ": components: " + component + ": ";
                resolved.get().errors().forEach(e -> errors.add(prefix + e));
                resolved.get().warnings().forEach(w -> warnings.add(prefix + w));
                if (resolved.get().use().isPresent()) {
                    used++;
                }
            }
        }
        MsmRuntime.LOGGER.info("[{}] {} block(s) open a screen of their own", MsmRuntime.MOD_ID, used);
        return report.withProblems(errors, warnings);
    }

    /** The menu type {@code msm_runtime:screen}; registered by {@link #register}. */
    public static ExtendedMenuType<MsmScreenMenu, ScreenOpening> menuType() {
        if (menuType == null) {
            throw new IllegalStateException(MENU_ID + " is not registered yet");
        }
        return menuType;
    }

    /** The slots of a machine block entity of {@code spec} (the furnace's three without a screen it can use). */
    public static MachineLayout machineLayout(BlockComponents.Machine spec) {
        return machine(spec).layout();
    }

    /** The screen a machine of {@code spec} uses, if any. */
    public static Optional<Use> machineScreen(BlockComponents.Machine spec) {
        return machine(spec).use();
    }

    /** The screen a container of {@code spec} uses, if any. */
    public static Optional<Use> containerScreen(BlockComponents.Container spec) {
        return spec.screen().isEmpty() ? Optional.empty() : container(spec).use();
    }

    /** The menu of {@code machine}'s own screen, or empty when it has none (the furnace menu opens). */
    public static Optional<AbstractContainerMenu> machineMenu(MsmMachineBlockEntity machine, int id, Inventory inventory) {
        return machineScreen(machine.spec()).map(use -> new MsmScreenMenu(id, inventory, machine, use.screenId(),
                Optional.of(use.screen()), use.slots(), machine.menuData(), machine::canProcess));
    }

    /**
     * The menu of {@code storage}'s own screen over {@code shown} (the block entity, or a player's own store), or empty
     * when it has none (the layout's vanilla menu opens).
     */
    public static Optional<AbstractContainerMenu> containerMenu(MsmStorageBlockEntity storage, int id, Inventory inventory, Container shown) {
        return containerScreen(storage.spec()).map(use -> new MsmScreenMenu(id, inventory, shown, use.screenId(),
                Optional.of(use.screen()), use.slots(), new SimpleContainerData(MsmScreenMenu.DATA_VALUES), stack -> true));
    }

    /** What a machine opens: the block entity itself, or with a screen of its own a provider that also sends the screen. */
    public static MenuProvider provider(MsmMachineBlockEntity machine) {
        return machineScreen(machine.spec())
                .<MenuProvider>map(use -> new Provider(machine.getDisplayName(), new ScreenOpening(use.screenId(), machine.getContainerSize()),
                        machine::createMenu))
                .orElse(machine);
    }

    /** What a container opens: the block entity itself, or with a screen of its own a provider that also sends the screen. */
    public static MenuProvider provider(MsmStorageBlockEntity storage) {
        return containerScreen(storage.spec())
                .<MenuProvider>map(use -> new Provider(storage.getDisplayName(), new ScreenOpening(use.screenId(), storage.getContainerSize()),
                        storage::createMenu))
                .orElse(storage);
    }

    /**
     * What a player's own store of {@code storage} opens (ADR 0104 D5): {@code vanilla} without a screen, else the screen's
     * menu over {@code store}.
     */
    public static MenuProvider storeProvider(MsmStorageBlockEntity storage, Container store, MenuProvider vanilla) {
        return containerScreen(storage.spec())
                .<MenuProvider>map(use -> new Provider(vanilla.getDisplayName(), new ScreenOpening(use.screenId(), store.getContainerSize()),
                        (id, inventory, player) -> containerMenu(storage, id, inventory, store).orElse(null)))
                .orElse(vanilla);
    }

    /** A menu provider that also sends the opening data, as Fabric's extended menu type needs. */
    private record Provider(Component name, ScreenOpening opening, MenuConstructor constructor) implements ExtendedMenuProvider<ScreenOpening> {
        @Override
        public ScreenOpening getScreenOpeningData(ServerPlayer player) {
            return opening;
        }

        @Override
        public Component getDisplayName() {
            return name;
        }

        @Override
        public AbstractContainerMenu createMenu(int id, Inventory inventory, Player player) {
            return constructor.createMenu(id, inventory, player);
        }
    }

    private static Resolved machine(BlockComponents.Machine spec) {
        boolean fuel = spec.power() == BlockComponents.MachinePower.FUEL;
        return RESOLVED.computeIfAbsent(new MachineKey(spec.screen(), spec.slots(), fuel), key -> {
            List<String> errors = new ArrayList<>();
            List<String> warnings = new ArrayList<>();
            boolean furnaceSlots = spec.slots().equals(BlockComponents.MachineSlots.FURNACE);
            Optional<Use> use = Optional.empty();
            MachineLayout wanted = new MachineLayout(spec.slots().inputs(), fuel, spec.slots().outputs());
            if (spec.screen().isPresent()) {
                Identifier screenId = spec.screen().get();
                ScreenDefinition screen = ScreenDefinition.loaded().get(screenId);
                if (screen == null) {
                    errors.add("screen " + screenId + " is not a loaded screen definition; the furnace menu opens");
                } else {
                    ScreenLayout.Result result = ScreenLayout.forMachine(screen, wanted);
                    result.errors().forEach(e -> errors.add("screen " + screenId + ": " + e + "; the furnace menu opens"));
                    result.warnings().forEach(w -> warnings.add("screen " + screenId + ": " + w));
                    if (result.ok()) {
                        use = Optional.of(new Use(screenId, screen, result.slots()));
                    }
                }
            }
            if (use.isEmpty() && !furnaceSlots) {
                errors.add("slots (" + spec.slots().inputs() + " input(s), " + spec.slots().outputs() + " output(s)) need a screen it"
                        + " can use (the furnace menu has three slots); the furnace's one input and one output are used");
            }
            return new Resolved(use.isPresent() ? wanted : MachineLayout.FURNACE, use, errors, warnings);
        });
    }

    private static Resolved container(BlockComponents.Container spec) {
        if (spec.screen().isEmpty()) {
            return new Resolved(MachineLayout.FURNACE, Optional.empty(), List.of(), List.of());
        }
        Identifier screenId = spec.screen().get();
        return RESOLVED.computeIfAbsent(new ContainerKey(screenId, spec.layout(), spec.slotCount()), key -> {
            List<String> errors = new ArrayList<>();
            List<String> warnings = new ArrayList<>();
            Optional<Use> use = Optional.empty();
            ScreenDefinition screen = ScreenDefinition.loaded().get(screenId);
            if (spec.layout() == BlockComponents.ContainerLayout.NONE) {
                errors.add("screen " + screenId + ": layout 'none' is a holder, which opens no menu; the screen is not used");
            } else if (screen == null) {
                errors.add("screen " + screenId + " is not a loaded screen definition; the vanilla menu opens");
            } else {
                ScreenLayout.Result result = ScreenLayout.forContainer(screen, spec.slotCount());
                result.errors().forEach(e -> errors.add("screen " + screenId + ": " + e + "; the vanilla menu opens"));
                result.warnings().forEach(w -> warnings.add("screen " + screenId + ": " + w));
                if (result.ok()) {
                    use = Optional.of(new Use(screenId, screen, result.slots()));
                }
            }
            return new Resolved(MachineLayout.FURNACE, use, errors, warnings);
        });
    }
}
