; data.inc - counts and indices of the game data tables in data.asm.
;
; data.asm and this file are the source of the game data and are edited by
; hand. A record is referenced by its index (its position in its table,
; counted from 0). Every index has a name here; data.asm and the code use
; only these names. When you add, remove or reorder records in data.asm,
; update the names and the counts below to match (see "Game data" in
; README.md). data.asm checks the table sizes against these counts at build
; time.

; ---- weapons (weapon_table) ----
%define WEAPON_AXE             0
%define WEAPON_BOW             1
%define WEAPON_DIAMOND_SWORD   2
%define WEAPON_HAND            3    ; fallback weapon, must exist
%define WEAPON_HELLFIRE_SCYTHE 4
%define WEAPON_IRON_SWORD      5
%define WEAPON_STONE_AXE       6
%define WEAPON_SWORD           7
%define WEAPON_COUNT           8
%define LOOTABLE_COUNT         6    ; entries of lootable_weapons
%define HAND_INDEX             WEAPON_HAND

; ---- enchantments (enchantment_table) ----
%define ENCH_FIRE              0
%define ENCH_POWER             1
%define ENCH_SHARPNESS         2
%define ENCHANTMENT_COUNT      3

; ---- items (item_table) ----
%define ITEM_ANCIENT_RELIC     0
%define ITEM_GEMSTONE          1
%define ITEM_GOLD_COIN         2
%define ITEM_TOTEM_OF_UNDYING  3
%define ITEM_COUNT             4

; ---- infos (info_table) ----
; The three infos with a passive effect are found by these names; -1 turns
; the effect off if the info does not exist.
%define INFO_BANDIT_RUMOR      0
%define INFO_HIDDEN_PATH       1
%define INFO_SAFE_REST         2
%define INFO_COUNT             3

; ---- groups (item, info and event group ids) ----
; Groups connect gain_item / gain_info events with the items and infos they
; hand out. Treasure items count as loot, revival items are totems.
%define GROUP_NONE             -1
%define GROUP_TREASURE         0
%define GROUP_REVIVAL          1
%define GROUP_TRAVELER         2
%define GROUP_DANGER           3

; ---- events (event_table) ----
%define EVENT_AMBUSH            0
%define EVENT_ENCHANTING_SHRINE 1
%define EVENT_FIND_TREASURE     2
%define EVENT_FIND_WEAPON       3
%define EVENT_HEALING_SPRING    4
%define EVENT_MEET_TRAVELER     5
%define EVENT_ROCKFALL          6
%define EVENT_VILLAGE_INN       7
%define EVENT_WANDERING_SHAMAN  8
%define EVENT_COUNT             9

; ---- locations (location_table) ----
%define LOC_FOREST             0
%define LOC_LAKE               1
%define LOC_MOUNTAIN           2
%define LOC_VILLAGE            3
%define LOCATION_COUNT         4

; ---- mobs (mob_table) ----
%define MOB_CHICKEN            0
%define MOB_DEMON_KING         1    ; the one boss
%define MOB_SKELETON           2
%define MOB_ZOMBIE             3
%define MOB_COUNT              4
%define REGULAR_MOB_COUNT      3    ; entries of regular_mobs
%define BOSS_INDEX             MOB_DEMON_KING

; ---- difficulties (difficulty_table) ----
%define DIFFICULTY_COUNT       5
