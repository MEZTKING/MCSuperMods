# Every tick, a gold block where each marker tagged sim_parity.order stands (B744): the
# command block scenarios show that command blocks run after the tick function.
execute as @e[type=minecraft:marker,tag=sim_parity.order] at @s run setblock ~ ~ ~ minecraft:gold_block
