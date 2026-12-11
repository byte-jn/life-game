; common.inc - shared constants, table layouts and macros of all modules.
;
; Register conventions (System V AMD64 like, although no libc is used):
;   arguments      rdi, rsi, rdx, rcx, r8, r9 / xmm0-xmm1 for doubles
;   return value   rax (rdx as second value), xmm0 for doubles
;   callee saved   rbx, rbp, r12-r15 (every routine preserves them)
;   caller saved   rax, rcx, rdx, rsi, rdi, r8-r11, all xmm registers
; The stack is kept 16 byte aligned at every call.
; The game is single threaded and never recursive, so most state lives in
; global .bss variables instead of stack frames.

%ifndef COMMON_INC
%define COMMON_INC

%include "data.inc"

; ---- Linux syscalls ----
%define SYS_READ          0
%define SYS_WRITE         1
%define SYS_NANOSLEEP     35
%define SYS_EXIT          60
%define SYS_CLOCK_GETTIME 228
%define SYS_GETRANDOM     318

; ---- rules of the game (described in README.md) ----
%define EVENT_CHANCE        0.7     ; a location triggers one of its events
%define ENCOUNTER_CHANCE    0.5     ; a mob attacks (after the event)
%define KILLS_PER_LEVEL     2       ; kills per level up
%define LEVEL_HP_BONUS      0.10    ; max health bonus per level up
%define LEVEL_UP_HEAL       0.25    ; healing on level up, part of max health
%define LEVEL_DAMAGE_BONUS  0.05    ; damage bonus per level above 1
%define MOB_LEVEL_SCALING   0.08    ; mob health bonus per hero level above 1
%define DROP_CHANCE         0.25    ; a defeated mob drops its weapon
%define BOSS_AFTER_KILLS    12      ; kills before the boss appears
%define DAMAGE_SPREAD_MIN   0.9     ; damage x random value in [MIN, MAX)
%define DAMAGE_SPREAD_MAX   1.1
%define RESPAWN_HEALTH      0.5     ; health after a respawn, part of max health
%define MOB_REGEN_DIVISOR   10.0    ; mobs regenerate regenerationRate / this per second
%define MAX_BATTLE_SECONDS  600.0   ; a battle ends (hero retreats) after this time
%define HIDDEN_PATH_FACTOR  0.5     ; lose_health x this with "Hidden Path"
%define BANDIT_RUMOR_FACTOR 0.75    ; lose_health x this with "Bandit Rumor"
%define SAFE_REST_FACTOR    2.0     ; regeneration x this in the village with "Safe Rest"
%define DEFAULT_DIFFICULTY  3       ; used at the end of input
%define DEFAULT_DELAY_MS    300

; ---- weapon_table entry (data.asm) ----
%define W_NAME   0          ; pointer to name
%define W_DUR    8          ; double durability (-1 = unbreakable)
%define W_DMG    16         ; double damage
%define W_CD     24         ; double cool down in seconds
%define W_LOOT   32         ; 1 = lootable
%define W_SIZE   40

; ---- enchantment_table entry ----
%define E_NAME   0
%define E_DESC   8
%define E_DMGF   16         ; double damage factor (1.15 = +15 %)
%define E_DURF   24         ; double durability factor
%define E_CDF    32         ; double cool down factor
%define E_SIZE   40

; ---- item_table / info_table entry ----
%define I_NAME   0
%define I_DESC   8
%define I_GROUP  16         ; group id (GROUP_* in data.inc)
%define I_SIZE   24

; ---- event_table entry ----
%define EV_NAME  0
%define EV_DESC  8
%define EV_KIND  16         ; EFFECT_* below
%define EV_VALUE 24
%define EV_GROUP 32         ; group id, -1 = none
%define EV_SIZE  40

%define EFFECT_LOSE_HEALTH      0
%define EFFECT_HEAL             1
%define EFFECT_GAIN_ITEM        2
%define EFFECT_GAIN_INFO        3
%define EFFECT_GAIN_WEAPON      4
%define EFFECT_GAIN_ENCHANTMENT 5

; ---- location_table entry ----
%define L_NAME    0
%define L_DESC    8
%define L_NEV     16        ; number of possible events
%define L_EVS     24        ; pointer to event indices (dq)
%define L_VILLAGE 32        ; 1 for the village (Safe Rest works there)
%define L_SIZE    40

; ---- mob_table entry ----
%define M_NAME   0
%define M_HEALTH 8
%define M_REGEN  16
%define M_BOSS   24
%define M_NW     32         ; number of weapon names
%define M_WS     40         ; pointer to weapon indices
%define M_NE     48
%define M_ES     56
%define M_SIZE   64

; ---- difficulty_table entry ----
%define D_SLOGAN   0
%define D_DIFF     8
%define D_CODE     16
%define D_NAME     24       ; pointer or 0
%define D_HEALTH   32
%define D_REGEN    40
%define D_EDM      48       ; double enemy damage multiplier
%define D_NORESP   56
%define D_RESPAWNS 64       ; -1 = unlimited
%define D_NW       72
%define D_WS       80
%define D_NE       88
%define D_ES       96
%define D_NI       104
%define D_IS       112
%define D_NF       120
%define D_FS       128
%define D_SIZE     136

; ---- runtime stack lists (player and mob inventories) ----
; A list is: dq count, then up to N entries of S_SIZE bytes.
; Entry: template index, count (copies), durability (double, weapons only).
%define S_IDX    0
%define S_COUNT  8
%define S_DUR    16
%define S_SIZE   24
%define LIST_BYTES(n) (8 + (n) * S_SIZE)

; ---- game outcome ----
%define OUTCOME_NONE      0
%define OUTCOME_VICTORY   1
%define OUTCOME_DEFEAT    2
%define OUTCOME_TURNLIMIT 3

; ---- macros for output ----
; PS "text"  prints a string literal (clobbers caller saved registers)
%macro PS 1
  [section .rodata]
  %%str: db %1, 0
  __SECT__
    lea rdi, [rel %%str]
    call out_str
%endmacro

; PSTR x   prints the zero terminated string at address x (register/memory)
%macro PSTR 1
    mov rdi, %1
    call out_str
%endmacro

; PINT x   prints the signed integer x
%macro PINT 1
    mov rdi, %1
    call out_int
%endmacro

; PNL      prints a line break
%macro PNL 0
    call out_nl
%endmacro

; ---- externals of the modules ----
; Every module defines MODULE_<NAME> before including this file, so it does
; not declare its own symbols as extern.
%ifndef MODULE_IO
extern out_str, out_int, out_char, out_nl, out_fixed1, out_flush, out_quiet
extern err_str, err_int, err_flush, read_line, sleep_ms, sys_exit
extern parse_long, trim, is_blank
%endif
%ifndef MODULE_RNG
extern rng_seed, rng_seed_default, rng_double, rng_int, round_half_up
%endif
%ifndef MODULE_DATA
extern weapon_table, lootable_weapons, enchantment_table, item_table, info_table
extern event_table, location_table, mob_table, regular_mobs, difficulty_table
%endif
%ifndef MODULE_MAIN
extern opt_seed, opt_has_seed, opt_delay, opt_difficulty, opt_name, opt_max_turns
%endif
%ifndef MODULE_GAME
extern p_name, p_diff, p_health, p_max, p_regen, p_edm, p_noresp, p_respawns
extern p_dead, p_deaths, p_level, p_kills, p_weapons, p_primary, p_enchs, p_items, p_infos
extern list_find, list_add, list_remove
extern player_heal, player_add_weapon, player_remove_weapon, player_best_weapon
extern print_entry, print_weapon_entry
extern game_init, game_run, game_play, game_summary, game_turn, game_outcome, find_difficulty
%endif
%ifndef MODULE_BATTLE
extern mob_spawn, battle_fight, mob_tmpl, mob_health, mob_max
%endif
%ifndef MODULE_EFFECTS
extern effects_apply, effects_regeneration
%endif

%endif
