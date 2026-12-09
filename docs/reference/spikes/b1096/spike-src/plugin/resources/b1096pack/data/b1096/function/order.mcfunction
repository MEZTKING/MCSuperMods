scoreboard objectives add b1096 dummy
scoreboard players set #seq b1096 0
scoreboard players reset #F1 b1096
scoreboard players reset #S1 b1096
scoreboard players reset #S3 b1096
scoreboard players reset #F2 b1096
scoreboard players reset #F2stone b1096
setblock 0 100 0 minecraft:air
scoreboard players add #seq b1096 1
scoreboard players operation #F1 b1096 = #seq b1096
msm_signal_PLUGIN order
scoreboard players add #seq b1096 1
scoreboard players operation #F2 b1096 = #seq b1096
execute if block 0 100 0 minecraft:stone run scoreboard players set #F2stone b1096 1
execute if block 0 100 0 minecraft:air run scoreboard players set #F2stone b1096 0
