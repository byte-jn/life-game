; data.asm - the game data: weapons, enchantments, items, infos, events,
; locations, mobs and difficulties (starting players).
;
; This file and data.inc are the source of the game data; edit them by hand
; and rebuild. README.md ("Game data") describes every table, its fields and
; the rules to keep when adding or changing records.
;
; Conventions:
; - Every record is a row of 8 byte values (dq). Texts are pointers to the
;   zero terminated strings at the end of this file, doubles are written as
;   floating point literals (80.0, 1.15), everything else is an integer.
; - Records are referenced by index; use the names from data.inc
;   (WEAPON_*, ENCH_*, ITEM_*, INFO_*, EVENT_*, LOC_*, MOB_*, GROUP_*).
; - Index lists are written with LIST (below); it checks every index and
;   defines <label>_count, which the records use as the length of the list.
; - CHECK_TABLE after each table stops the build when the number of records
;   does not match the count in data.inc.
%define MODULE_DATA
%include "common.inc"

; LIST label, limit, index, index, ...
; Defines "label: dq index, ..." (a single dq 0 placeholder for an empty
; list) and the constant label_count = number of indices. Every index must be
; in 0 .. limit - 1, otherwise the build stops with an error.
%macro LIST 2-*
  %define %%label %1
  %define %%limit %2
  %assign %%n %0 - 2
  %assign %{1}_N %%n
  %1:
  %{1}_count equ %%n
  %if %%n == 0
    dq 0                        ; empty list: placeholder, never read
  %else
    %rotate 2
    %rep %%n
      %if (%1) < 0 || (%1) >= %%limit
        %error %%label: index %1 is out of range (must be below %%limit)
      %endif
      dq %1
      %rotate 1
    %endrep
  %endif
%endmacro

; CHECK_TABLE start, end, record size, expected count
; Emits nothing. If the table between the labels does not hold exactly the
; expected number of records, NASM stops with "TIMES value ... is negative"
; at this line: fix the count in data.inc or the table.
%macro CHECK_TABLE 4
  times ((%2 - %1) - (%3) * (%4)) db 0
  times ((%3) * (%4) - (%2 - %1)) db 0
%endmacro

section .rodata

; ---- weapons (W_* in common.inc) ----
; name, durability (hits, -1.0 = unbreakable), damage per hit,
; coolDown (seconds between hits), lootable (1 = can be found and dropped)
global weapon_table
weapon_table:
    dq s_axe,             80.0, 12.0, 1.5, 1     ; WEAPON_AXE
    dq s_bow,             60.0,  8.0, 1.0, 1     ; WEAPON_BOW
    dq s_diamond_sword,  300.0, 20.0, 1.0, 1     ; WEAPON_DIAMOND_SWORD
    dq s_hand,            -1.0,  2.0, 0.8, 0     ; WEAPON_HAND (fallback)
    dq s_hellfire_scythe, -1.0, 40.0, 1.6, 0     ; WEAPON_HELLFIRE_SCYTHE (boss)
    dq s_iron_sword,     250.0,  7.0, 1.2, 1     ; WEAPON_IRON_SWORD
    dq s_stone_axe,      120.0,  9.0, 1.5, 1     ; WEAPON_STONE_AXE
    dq s_sword,          100.0, 10.0, 1.2, 1     ; WEAPON_SWORD
weapon_table_end:
CHECK_TABLE weapon_table, weapon_table_end, W_SIZE, WEAPON_COUNT

; all weapons with lootable = 1, in table order (gain_weapon picks from here)
global lootable_weapons
LIST lootable_weapons, WEAPON_COUNT, WEAPON_AXE, WEAPON_BOW, WEAPON_DIAMOND_SWORD, \
    WEAPON_IRON_SWORD, WEAPON_STONE_AXE, WEAPON_SWORD
%if lootable_weapons_N != LOOTABLE_COUNT
  %error "lootable_weapons: the number of entries differs from LOOTABLE_COUNT in data.inc"
%endif

; ---- enchantments (E_* in common.inc) ----
; name, description, then factors applied once per copy of the enchantment:
; damage, durability, coolDown (1.15 = +15 %, 0.9 = -10 %, 1.0 = no change)
global enchantment_table
enchantment_table:
    dq s_fire,      s_fire_desc,      1.15, 0.9,  1.1     ; ENCH_FIRE
    dq s_power,     s_power_desc,     1.2,  1.0,  1.05    ; ENCH_POWER
    dq s_sharpness, s_sharpness_desc, 1.1,  0.95, 1.0     ; ENCH_SHARPNESS
enchantment_table_end:
CHECK_TABLE enchantment_table, enchantment_table_end, E_SIZE, ENCHANTMENT_COUNT

; ---- items (I_* in common.inc): name, description, group ----
global item_table
item_table:
    dq s_ancient_relic,    s_ancient_relic_desc,    GROUP_TREASURE   ; ITEM_ANCIENT_RELIC
    dq s_gemstone,         s_gemstone_desc,         GROUP_TREASURE   ; ITEM_GEMSTONE
    dq s_gold_coin,        s_gold_coin_desc,        GROUP_TREASURE   ; ITEM_GOLD_COIN
    dq s_totem_of_undying, s_totem_of_undying_desc, GROUP_REVIVAL    ; ITEM_TOTEM_OF_UNDYING
item_table_end:
CHECK_TABLE item_table, item_table_end, I_SIZE, ITEM_COUNT

; ---- infos (I_* in common.inc): name, description, group ----
global info_table
info_table:
    dq s_bandit_rumor, s_bandit_rumor_desc, GROUP_TRAVELER   ; INFO_BANDIT_RUMOR
    dq s_hidden_path,  s_hidden_path_desc,  GROUP_TRAVELER   ; INFO_HIDDEN_PATH
    dq s_safe_rest,    s_safe_rest_desc,    GROUP_TRAVELER   ; INFO_SAFE_REST
info_table_end:
CHECK_TABLE info_table, info_table_end, I_SIZE, INFO_COUNT

; ---- events (EV_* in common.inc) ----
; name, description, effect (EFFECT_* in common.inc), value,
; group (GROUP_*, GROUP_NONE = no group)
global event_table
event_table:
    dq s_ambush,            s_ambush_desc,            EFFECT_LOSE_HEALTH,      10, GROUP_DANGER    ; EVENT_AMBUSH
    dq s_enchanting_shrine, s_enchanting_shrine_desc, EFFECT_GAIN_ENCHANTMENT,  1, GROUP_NONE      ; EVENT_ENCHANTING_SHRINE
    dq s_find_treasure,     s_find_treasure_desc,     EFFECT_GAIN_ITEM,         1, GROUP_TREASURE  ; EVENT_FIND_TREASURE
    dq s_find_weapon,       s_find_weapon_desc,       EFFECT_GAIN_WEAPON,       1, GROUP_NONE      ; EVENT_FIND_WEAPON
    dq s_healing_spring,    s_healing_spring_desc,    EFFECT_HEAL,            150, GROUP_NONE      ; EVENT_HEALING_SPRING
    dq s_meet_traveler,     s_meet_traveler_desc,     EFFECT_GAIN_INFO,         1, GROUP_TRAVELER  ; EVENT_MEET_TRAVELER
    dq s_rockfall,          s_rockfall_desc,          EFFECT_LOSE_HEALTH,      30, GROUP_DANGER    ; EVENT_ROCKFALL
    dq s_village_inn,       s_village_inn_desc,       EFFECT_HEAL,            100, GROUP_NONE      ; EVENT_VILLAGE_INN
    dq s_wandering_shaman,  s_wandering_shaman_desc,  EFFECT_GAIN_ITEM,         1, GROUP_REVIVAL   ; EVENT_WANDERING_SHAMAN
event_table_end:
CHECK_TABLE event_table, event_table_end, EV_SIZE, EVENT_COUNT

; ---- locations (L_* in common.inc) ----
; name, description, number of possible events, list of possible events,
; village (1 = Safe Rest doubles the regeneration here)
global location_table
location_table:
    dq s_forest,   s_forest_desc,   loc_events_forest_count,   loc_events_forest,   0   ; LOC_FOREST
    dq s_lake,     s_lake_desc,     loc_events_lake_count,     loc_events_lake,     0   ; LOC_LAKE
    dq s_mountain, s_mountain_desc, loc_events_mountain_count, loc_events_mountain, 0   ; LOC_MOUNTAIN
    dq s_village,  s_village_desc,  loc_events_village_count,  loc_events_village,  1   ; LOC_VILLAGE
location_table_end:
CHECK_TABLE location_table, location_table_end, L_SIZE, LOCATION_COUNT
LIST loc_events_forest, EVENT_COUNT, EVENT_AMBUSH, EVENT_FIND_TREASURE, \
    EVENT_MEET_TRAVELER, EVENT_FIND_WEAPON
LIST loc_events_lake, EVENT_COUNT, EVENT_MEET_TRAVELER, EVENT_HEALING_SPRING, \
    EVENT_FIND_TREASURE
LIST loc_events_mountain, EVENT_COUNT, EVENT_AMBUSH, EVENT_FIND_TREASURE, \
    EVENT_ROCKFALL, EVENT_FIND_WEAPON, EVENT_ENCHANTING_SHRINE
LIST loc_events_village, EVENT_COUNT, EVENT_MEET_TRAVELER, EVENT_FIND_TREASURE, \
    EVENT_VILLAGE_INN, EVENT_WANDERING_SHAMAN, EVENT_ENCHANTING_SHRINE

; ---- mobs (M_* in common.inc) ----
; name, health (also the maximum), regenerationRate, boss (1 = the final
; boss), weapon count, weapon list, enchantment count, enchantment list
global mob_table, regular_mobs
mob_table:
    dq s_chicken,    100, 10, 0, mob_weapons_chicken_count,    mob_weapons_chicken,    mob_enchs_chicken_count,    mob_enchs_chicken      ; MOB_CHICKEN
    dq s_demon_king, 1400, 20, 1, mob_weapons_demon_king_count, mob_weapons_demon_king, mob_enchs_demon_king_count, mob_enchs_demon_king   ; MOB_DEMON_KING
    dq s_skeleton,    80, 10, 0, mob_weapons_skeleton_count,   mob_weapons_skeleton,   mob_enchs_skeleton_count,   mob_enchs_skeleton     ; MOB_SKELETON
    dq s_zombie,     150, 10, 0, mob_weapons_zombie_count,     mob_weapons_zombie,     mob_enchs_zombie_count,     mob_enchs_zombie       ; MOB_ZOMBIE
mob_table_end:
CHECK_TABLE mob_table, mob_table_end, M_SIZE, MOB_COUNT
LIST mob_weapons_chicken, WEAPON_COUNT, WEAPON_IRON_SWORD
LIST mob_enchs_chicken, ENCHANTMENT_COUNT
LIST mob_weapons_demon_king, WEAPON_COUNT, WEAPON_HELLFIRE_SCYTHE
LIST mob_enchs_demon_king, ENCHANTMENT_COUNT
LIST mob_weapons_skeleton, WEAPON_COUNT, WEAPON_BOW
LIST mob_enchs_skeleton, ENCHANTMENT_COUNT
LIST mob_weapons_zombie, WEAPON_COUNT, WEAPON_STONE_AXE
LIST mob_enchs_zombie, ENCHANTMENT_COUNT

; all mobs with boss = 0, in table order (random encounters pick from here)
LIST regular_mobs, MOB_COUNT, MOB_CHICKEN, MOB_SKELETON, MOB_ZOMBIE
%if regular_mobs_N != REGULAR_MOB_COUNT
  %error "regular_mobs: the number of entries differs from REGULAR_MOB_COUNT in data.inc"
%endif

; ---- difficulties = starting players (D_* in common.inc) ----
; Two rows per record. The table order is the order of the menu.
; Row 1: slogan (shown name), difficulty (short text), code (number typed or
;        given with --difficulty, unique), fixed hero name (0 = ask),
;        health, regenerationRate, enemy damage multiplier (double),
;        noRespawn (1 = permadeath), respawns (-1 = unlimited)
; Row 2: count and list of the starting weapons, enchantments, items, infos
global difficulty_table
difficulty_table:
    dq s_d1_slogan, s_d1_difficulty, 1, s_d1_name, 1200, 15, 0.6, 0, -1
    dq diff_weapons_1_count, diff_weapons_1, diff_enchs_1_count, diff_enchs_1
    dq diff_items_1_count, diff_items_1, diff_infos_1_count, diff_infos_1
    dq s_d2_slogan, s_d2_difficulty, 2, 0, 1000, 12, 0.8, 0, 12
    dq diff_weapons_2_count, diff_weapons_2, diff_enchs_2_count, diff_enchs_2
    dq diff_items_2_count, diff_items_2, diff_infos_2_count, diff_infos_2
    dq s_d3_slogan, s_d3_difficulty, 3, 0, 1000, 10, 1.0, 0, 6
    dq diff_weapons_3_count, diff_weapons_3, diff_enchs_3_count, diff_enchs_3
    dq diff_items_3_count, diff_items_3, diff_infos_3_count, diff_infos_3
    dq s_d4_slogan, s_d4_difficulty, 4, s_d4_name, 900, 8, 1.5, 0, 3
    dq diff_weapons_4_count, diff_weapons_4, diff_enchs_4_count, diff_enchs_4
    dq diff_items_4_count, diff_items_4, diff_infos_4_count, diff_infos_4
    dq s_d5_slogan, s_d5_difficulty, 5, s_d5_name, 800, 10, 1.5, 1, -1
    dq diff_weapons_5_count, diff_weapons_5, diff_enchs_5_count, diff_enchs_5
    dq diff_items_5_count, diff_items_5, diff_infos_5_count, diff_infos_5
difficulty_table_end:
CHECK_TABLE difficulty_table, difficulty_table_end, D_SIZE, DIFFICULTY_COUNT
LIST diff_weapons_1, WEAPON_COUNT, WEAPON_SWORD
LIST diff_enchs_1, ENCHANTMENT_COUNT
LIST diff_items_1, ITEM_COUNT
LIST diff_infos_1, INFO_COUNT
LIST diff_weapons_2, WEAPON_COUNT, WEAPON_SWORD
LIST diff_enchs_2, ENCHANTMENT_COUNT
LIST diff_items_2, ITEM_COUNT
LIST diff_infos_2, INFO_COUNT
LIST diff_weapons_3, WEAPON_COUNT, WEAPON_SWORD
LIST diff_enchs_3, ENCHANTMENT_COUNT
LIST diff_items_3, ITEM_COUNT
LIST diff_infos_3, INFO_COUNT
LIST diff_weapons_4, WEAPON_COUNT, WEAPON_SWORD
LIST diff_enchs_4, ENCHANTMENT_COUNT
LIST diff_items_4, ITEM_COUNT
LIST diff_infos_4, INFO_COUNT
LIST diff_weapons_5, WEAPON_COUNT, WEAPON_SWORD
LIST diff_enchs_5, ENCHANTMENT_COUNT
LIST diff_items_5, ITEM_COUNT
LIST diff_infos_5, INFO_COUNT

; ---- strings (UTF-8, zero terminated; in backquotes \` and \\ need a backslash) ----
s_axe:              db `Axe`, 0
s_bow:              db `Bow`, 0
s_diamond_sword:    db `DiamondSword`, 0
s_hand:             db `Hand`, 0
s_hellfire_scythe:  db `Hellfire Scythe`, 0
s_iron_sword:       db `Iron Sword`, 0
s_stone_axe:        db `Stone Axe`, 0
s_sword:            db `Sword`, 0
s_fire:             db `Fire`, 0
s_fire_desc:        db `Flames lick along the blade: more damage, but slower swings and faster wear.`, 0
s_power:            db `Power`, 0
s_power_desc:       db `Every strike lands harder, at the cost of a slightly slower rhythm.`, 0
s_sharpness:        db `Sharpness`, 0
s_sharpness_desc:   db `A finely honed edge: more damage, a little more wear.`, 0
s_ancient_relic:    db `Ancient Relic`, 0
s_ancient_relic_desc: db `A worn relic covered in dust and old carvings.`, 0
s_gemstone:         db `Gemstone`, 0
s_gemstone_desc:    db `A small gemstone that catches the light beautifully.`, 0
s_gold_coin:        db `Gold Coin`, 0
s_gold_coin_desc:   db `A shiny gold coin with an old royal stamp.`, 0
s_totem_of_undying: db `Totem Of Undying`, 0
s_totem_of_undying_desc: db `Awaken from death to life`, 0
s_bandit_rumor:     db `Bandit Rumor`, 0
s_bandit_rumor_desc: db `The traveler whispers about bandits hiding near the mountain pass.`, 0
s_hidden_path:      db `Hidden Path`, 0
s_hidden_path_desc: db `A narrow hidden path can be used to avoid dangerous roads.`, 0
s_safe_rest:        db `Safe Rest`, 0
s_safe_rest_desc:   db `Resting near the village will help you recover faster.`, 0
s_ambush:           db `ambush`, 0
s_ambush_desc:      db `You are ambushed by a group of bandits!`, 0
s_enchanting_shrine: db `enchanting_shrine`, 0
s_enchanting_shrine_desc: db `An old shrine glows as you touch it. Your weapons feel different.`, 0
s_find_treasure:    db `find_treasure`, 0
s_find_treasure_desc: db `You find a hidden treasure chest!`, 0
s_find_weapon:      db `find_weapon`, 0
s_find_weapon_desc: db `Among old ruins you find a weapon that is still usable.`, 0
s_healing_spring:   db `healing_spring`, 0
s_healing_spring_desc: db `You drink from the clear water and feel refreshed.`, 0
s_meet_traveler:    db `meet_traveler`, 0
s_meet_traveler_desc: db `You meet a friendly traveler who gives you advice.`, 0
s_rockfall:         db `rockfall`, 0
s_rockfall_desc:    db `Rocks tumble down the slope and hit you.`, 0
s_village_inn:      db `village_inn`, 0
s_village_inn_desc: db `You rest at the inn. A warm meal and a soft bed.`, 0
s_wandering_shaman: db `wandering_shaman`, 0
s_wandering_shaman_desc: db `A wandering shaman gives you a carved totem.`, 0
s_forest:           db `forest`, 0
s_forest_desc:      db `A dense forest with tall trees and hidden secrets.`, 0
s_lake:             db `lake`, 0
s_lake_desc:        db `A calm lake surrounded by reeds and fish.`, 0
s_mountain:         db `mountain`, 0
s_mountain_desc:    db `A high mountain with dangerous cliffs and rare minerals.`, 0
s_village:          db `village`, 0
s_village_desc:     db `A peaceful village with friendly inhabitants and a market square.`, 0
s_chicken:          db `chicken`, 0
s_demon_king:       db `Demon King`, 0
s_skeleton:         db `skeleton`, 0
s_zombie:           db `zombie`, 0
s_d1_slogan:        db `Can I play, Daddy?`, 0
s_d1_difficulty:    db `very easy`, 0
s_d1_name:          db `Baby`, 0
s_d2_slogan:        db `Don't hurt me`, 0
s_d2_difficulty:    db `easy`, 0
s_d3_slogan:        db `Do or die`, 0
s_d3_difficulty:    db `normal`, 0
s_d4_slogan:        db `Call me Terror`, 0
s_d4_difficulty:    db `hard`, 0
s_d4_name:          db `Terror`, 0
s_d5_slogan:        db `Mein Leben`, 0
s_d5_difficulty:    db `permadeath`, 0
s_d5_name:          db `Real Man`, 0
