package b1156;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import net.minecraft.core.BlockPos;
import net.minecraft.core.NonNullList;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.Container;
import net.minecraft.world.MenuProvider;
import net.minecraft.world.inventory.AbstractContainerMenu;
import net.minecraft.world.inventory.ContainerInput;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.crafting.CraftingInput;
import net.minecraft.world.item.crafting.CraftingRecipe;
import net.minecraft.world.item.crafting.Recipe;
import net.minecraft.world.item.crafting.RecipeHolder;
import net.minecraft.world.item.crafting.RecipeType;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.block.state.properties.BlockStateProperties;

/** TQ6: crafting through the recipe manager, furnaces and machines over time, clicks in container menus. */
final class Screens {
    static ItemStack st(String id, int n) {
        if (id == null || id.isEmpty() || id.equals("_")) return ItemStack.EMPTY;
        Item item = BuiltInRegistries.ITEM.getOptional(Identifier.parse(id.contains(":") ? id : "minecraft:" + id)).orElse(null);
        if (item == null) return ItemStack.EMPTY;
        return new ItemStack(item, n);
    }

    static String show(ItemStack s) {
        if (s.isEmpty()) return "";
        String id = BuiltInRegistries.ITEM.getKey(s.getItem()).toString().replace("minecraft:", "");
        return s.getCount() + " " + id + (s.isDamaged() ? " dmg=" + s.getDamageValue() : "") + (s.getComponentsPatch().isEmpty() ? "" : " " + s.getComponentsPatch());
    }

    static void craft(MinecraftServer server, String file) {
        ServerLevel level = server.overworld();
        Map<String, Object> out = new LinkedHashMap<>();
        Object[][] grids = {
            {"crafting_table_2x2", 2, 2, "oak_planks oak_planks oak_planks oak_planks"},
            {"crafting_table_3x3_bottom_right", 3, 3, "_ _ _ _ oak_planks oak_planks _ oak_planks oak_planks"},
            {"crafting_table_mixed_planks", 2, 2, "oak_planks birch_planks spruce_planks oak_planks"},
            {"crafting_table_project_planks", 2, 2, "msm_sample_mod:maple_planks oak_planks oak_planks oak_planks"},
            {"sticks_mixed", 1, 2, "oak_planks birch_planks"},
            {"sticks_in_3x3_right_column", 3, 3, "_ _ oak_planks _ _ oak_planks _ _ _"},
            {"wooden_axe", 3, 3, "oak_planks oak_planks _ oak_planks stick _ _ stick _"},
            {"wooden_axe_mirrored", 3, 3, "_ oak_planks oak_planks _ stick oak_planks _ stick _"},
            {"flint_and_steel", 2, 1, "iron_ingot flint"},
            {"flint_and_steel_reversed_spread", 3, 3, "flint _ _ _ _ _ _ _ iron_ingot"},
            {"flint_and_steel_plus_dirt", 3, 1, "iron_ingot flint dirt"},
            {"torch_coal", 1, 2, "coal stick"},
            {"torch_charcoal", 1, 2, "charcoal stick"},
            {"oak_planks_from_log", 1, 1, "oak_log"},
            {"oak_planks_from_stripped_wood", 1, 1, "stripped_oak_wood"},
            {"cake", 3, 3, "milk_bucket milk_bucket milk_bucket sugar egg sugar wheat wheat wheat"},
            {"bread_top_row", 3, 3, "wheat wheat wheat _ _ _ _ _ _"},
            {"bread_bottom_row", 3, 3, "_ _ _ _ _ _ wheat wheat wheat"},
            {"chest", 3, 3, "oak_planks oak_planks oak_planks oak_planks _ oak_planks oak_planks oak_planks oak_planks"},
            {"orange_dye", 2, 1, "red_dye yellow_dye"},
            {"firework_rocket", 2, 1, "paper gunpowder"},
            {"firework_rocket_2", 3, 1, "paper gunpowder gunpowder"},
            {"dyed_leather_chestplate", 2, 1, "leather_chestplate red_dye"},
            {"two_damaged_swords", 2, 1, "iron_sword@100 iron_sword@200"},
            {"map_cloning", 2, 1, "filled_map map"},
            {"ruby_bricks_project", 2, 2, "stone stone stone stone"},
            {"maple_planks_project_tag", 1, 1, "msm_sample_mod:maple_log"},
            {"maple_fence_project", 3, 2, "msm_sample_mod:maple_planks stick msm_sample_mod:maple_planks msm_sample_mod:maple_planks stick msm_sample_mod:maple_planks"},
            {"nothing", 2, 1, "dirt diamond"},
            {"stacks_of_64", 2, 2, "oak_planks*64 oak_planks*64 oak_planks*64 oak_planks*64"},
            {"water_bucket_in_grid", 1, 1, "water_bucket"},
            {"honey_bottles_to_block", 2, 2, "honey_bottle honey_bottle honey_bottle honey_bottle"},
        };
        Map<String, Object> results = new LinkedHashMap<>();
        for (Object[] g : grids) {
            String name = (String) g[0];
            int w = (int) g[1];
            int h = (int) g[2];
            List<ItemStack> items = new ArrayList<>();
            for (String t : ((String) g[3]).split(" ")) {
                int n = 1;
                int dmg = -1;
                if (t.contains("*")) { n = Integer.parseInt(t.substring(t.indexOf('*') + 1)); t = t.substring(0, t.indexOf('*')); }
                if (t.contains("@")) { dmg = Integer.parseInt(t.substring(t.indexOf('@') + 1)); t = t.substring(0, t.indexOf('@')); }
                ItemStack s = st(t, n);
                if (dmg >= 0) s.setDamageValue(dmg);
                items.add(s);
            }
            CraftingInput input = CraftingInput.of(w, h, items);
            Optional<RecipeHolder<CraftingRecipe>> found = server.getRecipeManager().getRecipeFor(RecipeType.CRAFTING, input, level);
            Map<String, Object> r = new LinkedHashMap<>();
            r.put("grid", g[3]);
            if (found.isPresent()) {
                RecipeHolder<CraftingRecipe> holder = found.get();
                r.put("recipe", holder.id().identifier().toString());
                r.put("class", holder.value().getClass().getSimpleName());
                r.put("serializer", String.valueOf(BuiltInRegistries.RECIPE_SERIALIZER.getKey(holder.value().getSerializer())));
                r.put("result", show(holder.value().assemble(input)));
                NonNullList<ItemStack> rem = holder.value().getRemainingItems(input);
                List<String> rs = new ArrayList<>();
                for (ItemStack s : rem) if (!s.isEmpty()) rs.add(show(s));
                r.put("remaining", rs);
            } else {
                r.put("recipe", null);
            }
            results.put(name, r);
        }
        out.put("grids", results);
        Map<String, Integer> byType = new TreeMap<>();
        Map<String, Integer> byClass = new TreeMap<>();
        Map<String, Integer> byNamespace = new TreeMap<>();
        for (RecipeHolder<?> h : server.getRecipeManager().getRecipes()) {
            Recipe<?> v = h.value();
            byType.merge(String.valueOf(BuiltInRegistries.RECIPE_TYPE.getKey(v.getType())), 1, Integer::sum);
            byClass.merge(v.getClass().getSimpleName() + " <- " + BuiltInRegistries.RECIPE_SERIALIZER.getKey(v.getSerializer()), 1, Integer::sum);
            byNamespace.merge(h.id().identifier().getNamespace(), 1, Integer::sum);
        }
        out.put("recipesByType", byType);
        out.put("recipesByClass", byClass);
        out.put("recipesByNamespace", byNamespace);
        B1156Spike.write(file, out);
    }

    // ---- furnaces and machines ----

    static final BlockPos C = new BlockPos(4000, 120, 4000);

    static void cook(MinecraftServer server, String file) {
        ServerLevel level = server.overworld();
        Object[][] cases = {
            {"furnace_raw_iron_coal", "minecraft:furnace", "raw_iron*9", "coal*1"},
            {"furnace_raw_iron_planks", "minecraft:furnace", "raw_iron*3", "oak_planks*1"},
            {"furnace_cobblestone_lava_bucket", "minecraft:furnace", "cobblestone*64", "lava_bucket*1"},
            {"smoker_beef_coal", "minecraft:smoker", "beef*9", "coal*1"},
            {"blast_furnace_raw_iron_coal", "minecraft:blast_furnace", "raw_iron*9", "coal*1"},
            {"blast_furnace_beef_coal", "minecraft:blast_furnace", "beef*2", "coal*1"},
            {"fast_furnace_raw_iron_coal", "msm_sample_machines:fast_furnace", "raw_iron*9", "coal*1"},
            {"grinder_cobblestone_coal", "msm_sample_machines:grinder", "cobblestone*4", "coal*1"},
            {"grinder_gravel_coal", "msm_sample_machines:grinder", "gravel*4", "coal*1"},
            {"grinder_wool_coal", "msm_sample_machines:grinder", "white_wool*5", "coal*1"},
            {"grinder_bone_no_fuel", "msm_sample_machines:grinder", "bone*2", ""},
        };
        List<Map<String, Object>> log = new ArrayList<>();
        List<Object[]> live = new ArrayList<>();
        int i = 0;
        for (Object[] c : cases) {
            BlockPos p = C.offset(i * 3, 0, 0);
            i++;
            level.setBlock(p.below(), Blocks.STONE.defaultBlockState(), 3);
            Block b = BuiltInRegistries.BLOCK.getOptional(Identifier.parse((String) c[1])).orElse(null);
            if (b == null || b == Blocks.AIR) {
                log.add(B1156Spike.obj("case", c[0], "missing", c[1]));
                continue;
            }
            level.setBlock(p, b.defaultBlockState(), 3);
            BlockEntity be = level.getBlockEntity(p);
            if (!(be instanceof Container ct)) {
                log.add(B1156Spike.obj("case", c[0], "notAContainer", String.valueOf(be)));
                continue;
            }
            ct.setItem(0, parse((String) c[2]));
            ct.setItem(1, parse((String) c[3]));
            be.setChanged();
            live.add(new Object[] {c[0], p, ct, new String[] {""}});
            log.add(B1156Spike.obj("case", c[0], "block", c[1], "slots", ct.getContainerSize(), "startTick", B1156Spike.serverTick));
        }
        long start = B1156Spike.serverTick;
        for (int t = 0; t <= 1700; t++) {
            final int tt = t;
            B1156Spike.after(t + 1, () -> {
                for (Object[] l : live) {
                    Container ct = (Container) l[2];
                    BlockState s = level.getBlockState((BlockPos) l[1]);
                    String lit = s.hasProperty(BlockStateProperties.LIT) ? String.valueOf(s.getValue(BlockStateProperties.LIT)) : "?";
                    StringBuilder now = new StringBuilder("in=" + show(ct.getItem(0)) + " fuel=" + show(ct.getItem(1)) + " out=" + show(ct.getItem(2)) + " lit=" + lit);
                    for (int k = 3; k < ct.getContainerSize(); k++) now.append(" s").append(k).append('=').append(show(ct.getItem(k)));
                    String[] last = (String[]) l[3];
                    if (!now.toString().equals(last[0])) {
                        last[0] = now.toString();
                        log.add(B1156Spike.obj("case", l[0], "t", tt, "state", now.toString()));
                    }
                }
                if (tt == 1700) {
                    B1156Spike.write(file, B1156Spike.obj("note", "t counts ticks from the tick after the items were put in (t 0 is the first end of tick seen)", "start", start, "log", log));
                    B1156Spike.say("DONE cook");
                }
            });
        }
    }

    static ItemStack parse(String t) {
        if (t.isEmpty()) return ItemStack.EMPTY;
        int n = 1;
        if (t.contains("*")) { n = Integer.parseInt(t.substring(t.indexOf('*') + 1)); t = t.substring(0, t.indexOf('*')); }
        return st(t, n);
    }

    // ---- clicks in menus ----

    static Map<String, Object> inv(ServerPlayer p) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i < p.getInventory().getContainerSize(); i++) {
            ItemStack s = p.getInventory().getItem(i);
            if (!s.isEmpty()) m.put("inv" + i, show(s));
        }
        return m;
    }

    static Map<String, Object> menu(AbstractContainerMenu m) {
        Map<String, Object> o = new LinkedHashMap<>();
        for (int i = 0; i < m.slots.size(); i++) {
            ItemStack s = m.getSlot(i).getItem();
            if (!s.isEmpty()) o.put("slot" + i, show(s));
        }
        o.put("carried", show(m.getCarried()));
        return o;
    }

    static void clearInv(ServerPlayer p) {
        for (int i = 0; i < p.getInventory().getContainerSize(); i++) p.getInventory().setItem(i, ItemStack.EMPTY);
    }

    static void menus(MinecraftServer server, String file) {
        ServerLevel level = server.overworld();
        ServerPlayer pat = B1156Spike.pat();
        pat.setGameMode(GameType.SURVIVAL);
        BlockPos base = new BlockPos(4100, 120, 4000);
        pat.teleportTo(level, base.getX() + 0.5, base.getY(), base.getZ() - 1.5, java.util.Set.of(), 0f, 0f, false);
        Map<String, Object> out = new LinkedHashMap<>();
        BlockPos chestPos = base;
        BlockPos furnacePos = base.offset(2, 0, 0);
        BlockPos tablePos = base.offset(4, 0, 0);
        for (int x = -1; x <= 6; x++) level.setBlock(base.offset(x, -1, 0), Blocks.STONE.defaultBlockState(), 3);
        level.setBlock(chestPos, Blocks.CHEST.defaultBlockState(), 3);
        level.setBlock(furnacePos, Blocks.FURNACE.defaultBlockState(), 3);
        level.setBlock(tablePos, Blocks.CRAFTING_TABLE.defaultBlockState(), 3);
        Container chest = (Container) level.getBlockEntity(chestPos);
        // 1: chest slot 0 holds 64 stone, slot 1 7 dirt; the player's inventory is empty.
        clearInv(pat);
        chest.setItem(0, st("stone", 64));
        chest.setItem(1, st("dirt", 7));
        pat.openMenu((MenuProvider) level.getBlockEntity(chestPos));
        AbstractContainerMenu m = pat.containerMenu;
        out.put("chestMenu", B1156Spike.obj("class", m.getClass().getSimpleName(), "slots", m.slots.size()));
        out.put("1_before", menu(m));
        m.clicked(0, 0, ContainerInput.QUICK_MOVE, pat);
        out.put("1_shift_click_64_stone_from_chest", B1156Spike.obj("menu", menu(m), "inv", inv(pat)));
        m.clicked(1, 1, ContainerInput.PICKUP, pat);
        out.put("2_right_click_7_dirt", menu(m));
        m.clicked(5, 1, ContainerInput.PICKUP, pat);
        out.put("3_right_click_carried_onto_empty", menu(m));
        m.clicked(5, 0, ContainerInput.PICKUP, pat);
        out.put("4_left_click_carried_onto_same", menu(m));
        m.clicked(5, 0, ContainerInput.PICKUP, pat);
        out.put("5_left_click_take_all", menu(m));
        m.clicked(1, 0, ContainerInput.PICKUP, pat);
        out.put("6_left_click_drop_on_slot_with_same", menu(m));
        // 7: 64 stone again; the player has 60 stone in hotbar 0 and dirt everywhere else (no room but 4).
        clearInv(pat);
        chest.setItem(2, st("stone", 64));
        for (int i = 0; i < 36; i++) pat.getInventory().setItem(i, i == 0 ? st("stone", 60) : st("dirt", 64));
        m.clicked(2, 0, ContainerInput.QUICK_MOVE, pat);
        out.put("7_shift_click_with_room_for_4", B1156Spike.obj("menu", menu(m), "inv", inv(pat)));
        // 8: from the player's hotbar into the chest.
        clearInv(pat);
        pat.getInventory().setItem(0, st("cobblestone", 64));
        pat.getInventory().setItem(9, st("cobblestone", 10));
        int hotbar0 = -1;
        for (int i = 0; i < m.slots.size(); i++) if (m.getSlot(i).container == pat.getInventory() && m.getSlot(i).getContainerSlot() == 0) hotbar0 = i;
        out.put("8_hotbar0_menu_slot", hotbar0);
        m.clicked(hotbar0, 0, ContainerInput.QUICK_MOVE, pat);
        out.put("8_shift_click_hotbar_to_chest", B1156Spike.obj("menu", menu(m), "inv", inv(pat)));
        pat.closeContainer();
        // 9: the furnace's menu: shift-click raw iron, coal, oak planks and dirt from the player's inventory.
        clearInv(pat);
        pat.getInventory().setItem(9, st("raw_iron", 5));
        pat.getInventory().setItem(10, st("coal", 3));
        pat.getInventory().setItem(11, st("oak_planks", 4));
        pat.getInventory().setItem(12, st("dirt", 2));
        pat.getInventory().setItem(0, st("cobblestone", 2));
        pat.openMenu((MenuProvider) level.getBlockEntity(furnacePos));
        m = pat.containerMenu;
        out.put("furnaceMenu", B1156Spike.obj("class", m.getClass().getSimpleName(), "slots", m.slots.size()));
        for (int invSlot : new int[] {9, 10, 11, 12, 0}) {
            int ms = -1;
            for (int i = 0; i < m.slots.size(); i++) if (m.getSlot(i).container == pat.getInventory() && m.getSlot(i).getContainerSlot() == invSlot) ms = i;
            String what = show(pat.getInventory().getItem(invSlot));
            m.clicked(ms, 0, ContainerInput.QUICK_MOVE, pat);
            out.put("9_furnace_shift_click_inv" + invSlot + " (" + what + ")", B1156Spike.obj("menu", menu(m), "inv", inv(pat)));
        }
        pat.closeContainer();
        // 10: the crafting table: four stacks of 64 planks in the top-left 2 by 2; a left click and a shift-click on the result.
        clearInv(pat);
        BlockState table = level.getBlockState(tablePos);
        pat.openMenu(table.getMenuProvider(level, tablePos));
        m = pat.containerMenu;
        out.put("craftingMenu", B1156Spike.obj("class", m.getClass().getSimpleName(), "slots", m.slots.size()));
        for (int s : new int[] {1, 2, 4, 5}) m.getSlot(s).set(st("oak_planks", 64));
        m.slotsChanged(m.getSlot(1).container);
        out.put("10_grid_set", menu(m));
        m.clicked(0, 0, ContainerInput.PICKUP, pat);
        out.put("11_left_click_result", menu(m));
        m.clicked(0, 0, ContainerInput.PICKUP, pat);
        out.put("12_left_click_result_again", menu(m));
        m.clicked(0, 0, ContainerInput.QUICK_MOVE, pat);
        out.put("13_shift_click_result", B1156Spike.obj("menu", menu(m), "inv", inv(pat)));
        m.clicked(-999, 0, ContainerInput.PICKUP, pat);
        pat.closeContainer();
        out.put("14_after_close_inventory", inv(pat));
        B1156Spike.write(file, out);
        B1156Spike.say("DONE menus");
    }
}
