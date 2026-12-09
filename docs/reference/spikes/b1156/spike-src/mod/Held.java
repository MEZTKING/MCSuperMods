package b1156;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import net.minecraft.core.BlockPos;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.effect.MobEffectInstance;
import net.minecraft.world.effect.MobEffects;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.block.Blocks;

/** TQ10: the ticks msm:while_held (the ruby purse gives a ruby) and msm:while_worn (the ruby crown gives night vision) fire. */
final class Held {
    static void run(MinecraftServer server, String file) {
        ServerLevel level = server.overworld();
        ServerPlayer pat = B1156Spike.pat();
        BlockPos a = new BlockPos(6000, 120, 6000);
        for (int x = -2; x <= 2; x++) for (int z = -2; z <= 2; z++) level.setBlock(a.offset(x, -1, z), Blocks.STONE.defaultBlockState(), 3);
        pat.setGameMode(GameType.SURVIVAL);
        pat.teleportTo(level, a.getX() + 0.5, a.getY(), a.getZ() + 0.5, java.util.Set.of(), 0f, 0f, false);
        List<Map<String, Object>> log = new ArrayList<>();
        String[] cases = {"purse_main_hand", "purse_off_hand", "purse_hotbar_not_selected", "purse_main_inventory", "crown_worn", "crown_in_main_hand",
                "purse_main_and_crown_worn"};
        int start = 1;
        for (String c : cases) {
            final int s0 = start;
            B1156Spike.after(s0, () -> {
                Screens.clearInv(pat);
                for (EquipmentSlot s : EquipmentSlot.values()) pat.setItemSlot(s, ItemStack.EMPTY);
                pat.removeAllEffects();
                pat.getInventory().setSelectedSlot(0);
                ItemStack purse = new ItemStack(BuiltInRegistries.ITEM.getValue(Identifier.parse("msm_sample_mod:ruby_purse")));
                ItemStack crown = new ItemStack(BuiltInRegistries.ITEM.getValue(Identifier.parse("msm_sample_mod:ruby_crown")));
                switch (c) {
                    case "purse_main_hand" -> pat.getInventory().setItem(0, purse);
                    case "purse_off_hand" -> pat.setItemSlot(EquipmentSlot.OFFHAND, purse);
                    case "purse_hotbar_not_selected" -> pat.getInventory().setItem(3, purse);
                    case "purse_main_inventory" -> pat.getInventory().setItem(20, purse);
                    case "crown_worn" -> pat.setItemSlot(EquipmentSlot.HEAD, crown);
                    case "crown_in_main_hand" -> pat.getInventory().setItem(0, crown);
                    case "purse_main_and_crown_worn" -> { pat.getInventory().setItem(0, purse); pat.setItemSlot(EquipmentSlot.HEAD, crown); }
                    default -> { }
                }
                log.add(B1156Spike.obj("case", c, "set", true, "gameTime", level.getGameTime(), "serverTick", B1156Spike.serverTick,
                        "patId", pat.getId()));
            });
            for (int t = 1; t <= 45; t++) {
                final int tt = t;
                B1156Spike.after(s0 + t, () -> {
                    int rubies = 0;
                    for (int i = 0; i < pat.getInventory().getContainerSize(); i++) {
                        ItemStack s = pat.getInventory().getItem(i);
                        if (BuiltInRegistries.ITEM.getKey(s.getItem()).toString().equals("msm_sample_mod:ruby")) rubies += s.getCount();
                    }
                    MobEffectInstance nv = pat.getEffect(MobEffects.NIGHT_VISION);
                    log.add(B1156Spike.obj("case", c, "t", tt, "gameTime", level.getGameTime(), "rubies", rubies,
                            "nightVision", nv == null ? -1 : nv.getDuration()));
                });
            }
            start += 50;
        }
        B1156Spike.after(start + 2, () -> {
            B1156Spike.write(file, B1156Spike.obj("note", "read at the start of each server tick", "patId", pat.getId(), "log", log));
            B1156Spike.say("DONE held");
        });
    }
}
