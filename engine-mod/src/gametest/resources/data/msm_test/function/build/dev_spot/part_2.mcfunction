# The second part: a scheduled function has no place of its own, so it runs at the marker the first part left.
execute as @e[type=minecraft:marker,tag=msm_b1122_spot] at @s run setblock ~ ~1 ~ minecraft:diamond_block
kill @e[type=minecraft:marker,tag=msm_b1122_spot]
