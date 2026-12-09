# msm:building {"id":"example:town/castle","origin":[20,0,35],"parts":2,"size":[40,10,70]}
# Places the building example:town/castle, its origin block where this function is run.
# It keeps the spot with a marker; its 2 parts follow one a tick from the next tick, and a last step tidies up.
scoreboard objectives add msm.build dummy
execute store result score #msm.build.forced msm.build run forceload query ~ ~
forceload add ~ ~
execute unless score #msm.build.forced msm.build matches 1 run summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+example+town+castle+T0+S2"]}
execute if score #msm.build.forced msm.build matches 1 run summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+example+town+castle+T0+S2","msm.build.spot"]}
scoreboard players add #msm.build+example+town+castle+T0+S2.n msm.build 1
schedule function example:build/town/castle/part_2 1t append
