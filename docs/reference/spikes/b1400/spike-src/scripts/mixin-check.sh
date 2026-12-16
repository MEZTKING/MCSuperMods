#!/bin/bash
# usage: mixin-check.sh <patched-minecraft.jar>
J=$1; JP=/tmp/claude-0/s/250447040010/scratchpad/jdk25/jdk-25.0.5.1+2/bin/javap
chk(){ cls=$1; pat=$2; out=$($JP -cp "$J" -s -p "$cls" 2>&1 | grep -A1 -E "$pat" | grep 'descriptor' | head -3 | tr -s ' ' | tr '\n' ' '); [ -n "$out" ] && echo "OK   $cls $pat :: $out" || echo "MISS $cls $pat"; }
chk net.minecraft.world.item.component.Consumable ' onConsume\('
chk net.minecraft.world.item.BlockItem ' place\('
chk net.minecraft.world.level.ServerExplosion ' explode\('
chk net.minecraft.world.level.ServerExplosion ' interactWithBlocks\('
chk net.minecraft.world.level.ServerExplosion ' createFire\('
chk net.minecraft.world.item.ItemStack ' onCraftedBy\('
chk net.minecraft.world.entity.item.ItemEntity ' playerTouch\('
chk net.minecraft.advancements.AdvancementRewards ' grant\('
chk net.minecraft.server.PlayerAdvancements ' award\('
chk net.minecraft.world.entity.Entity ' isInWater\('
chk net.minecraft.world.entity.Entity ' isInLava\('
chk net.minecraft.world.entity.Entity ' isUnderWater\('
chk net.minecraft.client.renderer.fog.FogRenderer ' setupFog\('
