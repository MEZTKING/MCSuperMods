# The last step of the building example:town/castle turned a quarter clockwise: lets the chunks go and removes the marker.
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S4,limit=1] add msm.build.now
execute store result score #msm.build.found msm.build if entity @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S4,tag=msm.build.now]
execute if score #msm.build.found msm.build matches 0 run scoreboard players add #msm.build+example+town+castle+T90+S4 msm.build 1
execute if score #msm.build.found msm.build matches 0 if score #msm.build+example+town+castle+T90+S4 msm.build matches ..1200 run schedule function example:build/town/castle/turned_90/part_4 1t append
execute if score #msm.build+example+town+castle+T90+S4 msm.build matches 1201.. run scoreboard players reset #msm.build+example+town+castle+T90+S4.n msm.build
execute if score #msm.build+example+town+castle+T90+S4 msm.build matches 1201.. run scoreboard players reset #msm.build+example+town+castle+T90+S4 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players reset #msm.build+example+town+castle+T90+S4 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players remove #msm.build+example+town+castle+T90+S4.n msm.build 1
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.0] run forceload remove ~4 ~12
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.1] run forceload remove ~4 ~19
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.2] run forceload remove ~20 ~12
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.3] run forceload remove ~20 ~19
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.4] run forceload remove ~34 ~12
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.5] run forceload remove ~34 ~19
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.6] run forceload remove ~35 ~12
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.7] run forceload remove ~35 ~28
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.8] run forceload remove ~35 ~44
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.9] run forceload remove ~43 ~12
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.10] run forceload remove ~43 ~28
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.11] run forceload remove ~43 ~44
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.spot] run forceload remove ~ ~
kill @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S4,tag=msm.build.now]
execute if score #msm.build.found msm.build matches 1 if score #msm.build+example+town+castle+T90+S4.n msm.build matches 1.. run schedule function example:build/town/castle/turned_90/part_4 1t append
