# The last step of the building example:town/castle turned a quarter anticlockwise: lets the chunks go and removes the marker.
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S4,limit=1] add msm.build.now
execute store result score #msm.build.found msm.build if entity @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S4,tag=msm.build.now]
execute if score #msm.build.found msm.build matches 0 run scoreboard players add #msm.build+example+town+castle+T270+S4 msm.build 1
execute if score #msm.build.found msm.build matches 0 if score #msm.build+example+town+castle+T270+S4 msm.build matches ..1200 run schedule function example:build/town/castle/turned_270/part_4 1t append
execute if score #msm.build+example+town+castle+T270+S4 msm.build matches 1201.. run scoreboard players reset #msm.build+example+town+castle+T270+S4.n msm.build
execute if score #msm.build+example+town+castle+T270+S4 msm.build matches 1201.. run scoreboard players reset #msm.build+example+town+castle+T270+S4 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players reset #msm.build+example+town+castle+T270+S4 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players remove #msm.build+example+town+castle+T270+S4.n msm.build 1
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.0] run forceload remove ~-35 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.1] run forceload remove ~-35 ~-3
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.2] run forceload remove ~-35 ~13
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.3] run forceload remove ~-35 ~20
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.4] run forceload remove ~-27 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.5] run forceload remove ~-27 ~-3
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.6] run forceload remove ~-27 ~13
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.7] run forceload remove ~-27 ~20
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.8] run forceload remove ~-26 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.9] run forceload remove ~-26 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.10] run forceload remove ~-10 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.11] run forceload remove ~-10 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.12] run forceload remove ~-4 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.13] run forceload remove ~-4 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.spot] run forceload remove ~ ~
kill @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S4,tag=msm.build.now]
execute if score #msm.build.found msm.build matches 1 if score #msm.build+example+town+castle+T270+S4.n msm.build matches 1.. run schedule function example:build/town/castle/turned_270/part_4 1t append
