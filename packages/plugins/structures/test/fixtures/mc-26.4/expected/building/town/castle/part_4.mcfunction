# The last step of the building example:town/castle: lets the chunks go and removes the marker.
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S4,limit=1] add msm.build.now
execute store result score #msm.build.found msm.build if entity @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S4,tag=msm.build.now]
execute if score #msm.build.found msm.build matches 0 run scoreboard players add #msm.build+example+town+castle+T0+S4 msm.build 1
execute if score #msm.build.found msm.build matches 0 if score #msm.build+example+town+castle+T0+S4 msm.build matches ..1200 run schedule function example:build/town/castle/part_4 1t append
execute if score #msm.build+example+town+castle+T0+S4 msm.build matches 1201.. run scoreboard players reset #msm.build+example+town+castle+T0+S4.n msm.build
execute if score #msm.build+example+town+castle+T0+S4 msm.build matches 1201.. run scoreboard players reset #msm.build+example+town+castle+T0+S4 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players reset #msm.build+example+town+castle+T0+S4 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players remove #msm.build+example+town+castle+T0+S4.n msm.build 1
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.0] run forceload remove ~12 ~-35
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.1] run forceload remove ~12 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.2] run forceload remove ~12 ~-3
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.3] run forceload remove ~20 ~-35
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.4] run forceload remove ~20 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.5] run forceload remove ~20 ~-3
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.spot] run forceload remove ~ ~
kill @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S4,tag=msm.build.now]
execute if score #msm.build.found msm.build matches 1 if score #msm.build+example+town+castle+T0+S4.n msm.build matches 1.. run schedule function example:build/town/castle/part_4 1t append
