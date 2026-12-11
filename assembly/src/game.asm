; game.asm - the hero, inventory lists and the turn loop (Java: Player,
; Stackable, Instance).
;
; Player state lives in global variables (p_*). Inventories are stack lists
; (see common.inc): weapons, enchantments, items and infos keep the order in
; which they were gained, like the Java lists, and equal names stack (count).

%define MODULE_GAME
%include "common.inc"

global p_name, p_diff, p_health, p_max, p_regen, p_edm, p_noresp, p_respawns
global p_dead, p_deaths, p_level, p_kills, p_weapons, p_primary, p_enchs, p_items, p_infos
global list_find, list_add, list_remove
global player_heal, player_add_weapon, player_remove_weapon, player_best_weapon
global print_entry, print_weapon_entry
global game_init, game_run, game_play, game_summary, game_turn, game_outcome
global find_difficulty

%define NAME_CAP 256

section .bss
p_name:      resq 1          ; pointer to the hero name
p_name_buf:  resb NAME_CAP   ; name typed at the prompt
line_buf:    resb NAME_CAP   ; input line of the difficulty prompt
p_diff:      resq 1          ; pointer to the difficulty_table entry
p_health:    resq 1
p_max:       resq 1
p_regen:     resq 1
p_edm:       resq 1          ; double enemy damage multiplier
p_noresp:    resq 1
p_respawns:  resq 1          ; -1 = unlimited
p_dead:      resq 1
p_deaths:    resq 1
p_level:     resq 1
p_kills:     resq 1
p_primary:   resq 1          ; pointer to the primary entry in p_weapons
p_weapons:   resb LIST_BYTES(WEAPON_COUNT)
p_enchs:     resb LIST_BYTES(ENCHANTMENT_COUNT)
p_items:     resb LIST_BYTES(ITEM_COUNT)
p_infos:     resb LIST_BYTES(INFO_COUNT)
game_turn:   resq 1
game_outcome: resq 1         ; OUTCOME_*
boss_kills:  resq 1          ; kills needed before the boss appears
cur_location: resq 1         ; pointer to the location_table entry

section .text

; ===================================================================== lists

; list_find(rdi = list, rsi = template index) -> rax = entry or 0.
list_find:
    mov rcx, [rdi]
    lea rax, [rdi + 8]
.loop:
    test rcx, rcx
    jz .none
    cmp [rax + S_IDX], rsi
    je .done
    add rax, S_SIZE
    dec rcx
    jmp .loop
.none:
    xor eax, eax
.done:
    ret

; list_add(rdi = list, rsi = template index) -> rax = entry, rdx = 1 if the
; entry is new (count 1, durability 0), 0 if an existing entry was stacked
; (count + 1). Java: Stackable.addOrStack with a fresh copy.
list_add:
    push rdi
    call list_find
    pop rdi
    test rax, rax
    jz .new
    inc qword [rax + S_COUNT]
    xor edx, edx
    ret
.new:
    mov rcx, [rdi]
    imul rax, rcx, S_SIZE
    lea rax, [rdi + 8 + rax]
    inc rcx
    mov [rdi], rcx
    mov [rax + S_IDX], rsi
    mov qword [rax + S_COUNT], 1
    mov qword [rax + S_DUR], 0
    mov edx, 1
    ret

; list_remove(rdi = list, rsi = entry) - removes the entry, later entries
; move one place down.
list_remove:
    mov rcx, [rdi]
    imul rax, rcx, S_SIZE
    lea rax, [rdi + 8 + rax]     ; end of the used part
    lea rdx, [rsi + S_SIZE]
.move:
    cmp rdx, rax
    jae .done
    mov r8, [rdx]
    mov [rdx - S_SIZE], r8
    add rdx, 8
    jmp .move
.done:
    dec qword [rdi]
    ret

; ==================================================================== player

; weapon_add_to(rdi = list, rsi = weapon index) -> rax = entry. Adds a fresh
; copy of the weapon (full durability) or stacks it.
weapon_add_to:
    push rbx
    mov rbx, rsi
    call list_add
    test rdx, rdx
    jz .done
    imul rcx, rbx, W_SIZE
    lea rdx, [rel weapon_table]
    mov rcx, [rdx + rcx + W_DUR]
    mov [rax + S_DUR], rcx
.done:
    pop rbx
    ret

; player_best_weapon() -> rax = weapon entry with the highest damage per
; second (first one on equal values), 0 if there is none.
player_best_weapon:
    lea rsi, [rel p_weapons]
    mov rcx, [rsi]
    add rsi, 8
    xor eax, eax
    lea rdx, [rel weapon_table]
.loop:
    test rcx, rcx
    jz .done
    cmp qword [rsi + S_COUNT], 0
    jle .skip
    imul r8, [rsi + S_IDX], W_SIZE
    movsd xmm0, [rdx + r8 + W_DMG]
    divsd xmm0, [rdx + r8 + W_CD]
    test rax, rax
    jz .take
    comisd xmm0, xmm1
    jbe .skip
.take:
    mov rax, rsi
    movapd xmm1, xmm0
.skip:
    add rsi, S_SIZE
    dec rcx
    jmp .loop
.done:
    ret

; player_add_weapon(rdi = weapon index) - adds a weapon, drops "Hand" if the
; hero now has another weapon, and makes the best weapon primary.
player_add_weapon:
    sub rsp, 8
    mov rsi, rdi
    lea rdi, [rel p_weapons]
    call weapon_add_to
    lea rdi, [rel p_weapons]
    mov esi, HAND_INDEX
    call list_find
    test rax, rax
    jz .best
    cmp qword [rel p_weapons], 1
    jbe .best
    lea rdi, [rel p_weapons]
    mov rsi, rax
    call list_remove
.best:
    call player_best_weapon
    mov [rel p_primary], rax
    add rsp, 8
    ret

; player_remove_weapon(rdi = entry) - removes a broken weapon; the best
; remaining weapon or "Hand" becomes primary.
player_remove_weapon:
    sub rsp, 8
    mov rsi, rdi
    lea rdi, [rel p_weapons]
    call list_remove
    cmp qword [rel p_weapons], 0
    jne .best
    lea rdi, [rel p_weapons]
    mov esi, HAND_INDEX
    call weapon_add_to
.best:
    call player_best_weapon
    mov [rel p_primary], rax
    add rsp, 8
    ret

; player_heal(rdi = amount) - heals, never above the maximum; nothing for a
; dead hero or an amount <= 0.
player_heal:
    test rdi, rdi
    jle .done
    cmp qword [rel p_dead], 0
    jne .done
    add rdi, [rel p_health]
    mov rax, [rel p_max]
    cmp rdi, rax
    cmovg rdi, rax
    mov [rel p_health], rdi
.done:
    ret

; add_kill() -> rax = 1 on level up. Every KILLS_PER_LEVEL kills: level + 1,
; max health x 1.10, heal 25 % of the new max health.
add_kill:
    sub rsp, 8
    inc qword [rel p_kills]
    mov rax, [rel p_kills]
    xor edx, edx
    mov ecx, KILLS_PER_LEVEL
    div rcx
    test rdx, rdx
    jnz .no
    inc qword [rel p_level]
    movsd xmm1, [rel one]
    addsd xmm1, [rel level_hp_bonus]
    cvtsi2sd xmm0, [rel p_max]
    mulsd xmm0, xmm1
    call java_round
    mov [rel p_max], rax
    cvtsi2sd xmm0, rax
    mulsd xmm0, [rel level_up_heal]
    call java_round
    mov rdi, rax
    call player_heal
    mov eax, 1
    add rsp, 8
    ret
.no:
    xor eax, eax
    add rsp, 8
    ret

; loot_count() -> rax = number of items of the group "treasure".
loot_count:
    lea rsi, [rel p_items]
    mov rcx, [rsi]
    add rsi, 8
    xor eax, eax
    lea rdx, [rel item_table]
.loop:
    test rcx, rcx
    jz .done
    imul r8, [rsi + S_IDX], I_SIZE
    cmp qword [rdx + r8 + I_GROUP], GROUP_TREASURE
    jne .next
    add rax, [rsi + S_COUNT]
.next:
    add rsi, S_SIZE
    dec rcx
    jmp .loop
.done:
    ret

; ================================================================= printing

; print_entry(rdi = name, rsi = count) - "name" or "name xN" (Stackable).
print_entry:
    push rbx
    mov rbx, rsi
    call out_str
    cmp rbx, 1
    je .done
    PS " x"
    PINT rbx
.done:
    pop rbx
    ret

; print_weapon_entry(rdi = entry) - like Weapon.toString: name, count and,
; for breakable weapons, the rounded durability in brackets.
print_weapon_entry:
    push rbx
    push r12
    sub rsp, 8
    mov rbx, rdi
    imul r12, [rbx + S_IDX], W_SIZE
    lea rax, [rel weapon_table]
    add r12, rax
    mov rdi, [r12 + W_NAME]
    mov rsi, [rbx + S_COUNT]
    call print_entry
    xorpd xmm1, xmm1
    comisd xmm1, [r12 + W_DUR]
    ja .done                ; unbreakable (durability < 0)
    PS " ("
    movsd xmm0, [rbx + S_DUR]
    xorpd xmm1, xmm1
    maxsd xmm0, xmm1
    call java_round
    PINT rax
    PS ")"
.done:
    add rsp, 8
    pop r12
    pop rbx
    ret

; print_list(rdi = list, rsi = table, rdx = entry size, rcx = 1 for weapons)
; prints all entries separated by ", ", or "-" for an empty list.
print_list:
    push rbx
    push r12
    push r13
    push r14
    push r15
    mov rbx, [rdi]
    lea r12, [rdi + 8]
    mov r13, rsi
    mov r14, rdx
    mov r15, rcx
    test rbx, rbx
    jnz .loop
    PS "-"
    jmp .done
.loop:
    test r15, r15
    jz .plain
    mov rdi, r12
    call print_weapon_entry
    jmp .next
.plain:
    mov rax, [r12 + S_IDX]
    imul rax, r14
    mov rdi, [r13 + rax]    ; name is the first field of every table
    mov rsi, [r12 + S_COUNT]
    call print_entry
.next:
    add r12, S_SIZE
    dec rbx
    jz .done
    PS ", "
    jmp .loop
.done:
    pop r15
    pop r14
    pop r13
    pop r12
    pop rbx
    ret

; print_name() - prints the hero name.
print_name:
    mov rdi, [rel p_name]
    jmp out_str

; ===================================================================== setup

; find_difficulty(rdi = code) -> rax = difficulty_table entry or 0.
find_difficulty:
    lea rax, [rel difficulty_table]
    mov ecx, DIFFICULTY_COUNT
.loop:
    cmp [rax + D_CODE], rdi
    je .done
    add rax, D_SIZE
    dec ecx
    jnz .loop
    xor eax, eax
.done:
    ret

; add_names(rdi = list, rsi = index array, rdx = count, rcx = 1 for weapons)
; adds every template index of the array to the list.
add_names:
    push rbx
    push r12
    push r13
    push r14
    sub rsp, 8
    mov rbx, rdi
    mov r12, rsi
    mov r13, rdx
    mov r14, rcx
.loop:
    test r13, r13
    jz .done
    mov rdi, rbx
    mov rsi, [r12]
    test r14, r14
    jz .plain
    call weapon_add_to
    jmp .next
.plain:
    call list_add
.next:
    add r12, 8
    dec r13
    jmp .loop
.done:
    add rsp, 8
    pop r14
    pop r13
    pop r12
    pop rbx
    ret

; game_init(rdi = difficulty entry) - new hero for the difficulty and a new
; game (turn 0, no outcome). Java: Catalog.newPlayer + Player.resolve.
game_init:
    push rbx
    mov rbx, rdi
    mov [rel p_diff], rdi
    mov rax, [rbx + D_NAME]
    mov [rel p_name], rax
    mov rax, [rbx + D_HEALTH]
    mov [rel p_health], rax
    mov [rel p_max], rax
    mov rax, [rbx + D_REGEN]
    mov [rel p_regen], rax
    mov rax, [rbx + D_EDM]
    mov [rel p_edm], rax
    mov rax, [rbx + D_NORESP]
    mov [rel p_noresp], rax
    mov rax, [rbx + D_RESPAWNS]
    mov [rel p_respawns], rax
    xor eax, eax
    mov [rel p_dead], rax
    mov [rel p_deaths], rax
    mov [rel p_kills], rax
    mov [rel p_weapons], rax
    mov [rel p_enchs], rax
    mov [rel p_items], rax
    mov [rel p_infos], rax
    mov [rel game_turn], rax
    mov [rel game_outcome], rax
    mov qword [rel p_level], 1
    mov qword [rel boss_kills], BOSS_AFTER_KILLS
    lea rdi, [rel p_weapons]
    mov rsi, [rbx + D_WS]
    mov rdx, [rbx + D_NW]
    mov ecx, 1
    call add_names
    lea rdi, [rel p_enchs]
    mov rsi, [rbx + D_ES]
    mov rdx, [rbx + D_NE]
    xor ecx, ecx
    call add_names
    lea rdi, [rel p_items]
    mov rsi, [rbx + D_IS]
    mov rdx, [rbx + D_NI]
    xor ecx, ecx
    call add_names
    lea rdi, [rel p_infos]
    mov rsi, [rbx + D_FS]
    mov rdx, [rbx + D_NF]
    xor ecx, ecx
    call add_names
    cmp qword [rel p_weapons], 0
    jne .best
    lea rdi, [rel p_weapons]
    mov esi, HAND_INDEX
    call weapon_add_to
.best:
    call player_best_weapon
    mov [rel p_primary], rax
    pop rbx
    ret

; choose_difficulty() -> rax = difficulty entry, asked on the console.
; Invalid numbers are asked again; at the end of input difficulty 3 is used.
choose_difficulty:
    push rbx
    push r12
    push r13
.menu:
    PS `Choose one of the difficulties:\n`
    lea rbx, [rel difficulty_table]
    mov r12d, DIFFICULTY_COUNT
.entry:
    PS " "
    PINT [rbx + D_CODE]
    PS " - "
    PSTR [rbx + D_SLOGAN]
    PS " ("
    PSTR [rbx + D_DIFF]
    PS `)\n`
    add rbx, D_SIZE
    dec r12d
    jnz .entry
.read:
    PNL                     ; the prompt is printed with println
    lea rdi, [rel line_buf]
    mov esi, NAME_CAP
    call read_line
    test rax, rax
    js .eof
    lea rdi, [rel line_buf]
    call trim
    mov rdi, rax
    call parse_long
    test rdx, rdx
    jz .not_a_number
    movsxd rcx, eax         ; must fit into a Java int
    cmp rcx, rax
    jne .not_a_number
    mov rdi, rax
    call find_difficulty
    test rax, rax
    jnz .done
    PS `Unknown difficulty, try again\n`
    jmp .menu
.not_a_number:
    PS "Please enter a number:"
    jmp .read
.eof:
    PS "No input, using difficulty "
    PINT DEFAULT_DIFFICULTY
    PNL
    mov edi, DEFAULT_DIFFICULTY
    call find_difficulty
.done:
    pop r13
    pop r12
    pop rbx
    ret

; configure_name(rdi = --name or 0) - name from --name (if not blank), else
; the difficulty's name, else asked (empty input or EOF: "Hero").
configure_name:
    push rbx
    mov rbx, rdi
    test rbx, rbx
    jz .template
    call is_blank
    test rax, rax
    jnz .template
    mov [rel p_name], rbx
    jmp .done
.template:
    mov rax, [rel p_name]
    test rax, rax
    jz .ask
    cmp byte [rax], 0
    jne .done
.ask:
    PS `How would you like to be known under: \n`
    lea rdi, [rel p_name_buf]
    mov esi, NAME_CAP
    call read_line
    test rax, rax
    js .hero
    lea rdi, [rel p_name_buf]
    call trim
    cmp byte [rax], 0
    je .hero
    mov [rel p_name], rax
    jmp .done
.hero:
    lea rax, [rel hero_name]
    mov [rel p_name], rax
.done:
    pop rbx
    ret

; game_run(rdi = difficulty entry or 0 to ask, rsi = --name or 0)
; Sets up the hero (asking if needed) and plays the game.
game_run:
    push rbx
    push r12
    sub rsp, 8
    mov r12, rsi
    mov rbx, rdi
    test rbx, rbx
    jnz .init
    call choose_difficulty
    mov rbx, rax
.init:
    mov rdi, rbx
    call game_init
    mov rdi, r12
    call configure_name
    call print_name
    PS ` sets out on difficulty "`
    PSTR [rbx + D_SLOGAN]
    PS `".\n`
    call game_play
    add rsp, 8
    pop r12
    pop rbx
    ret

; game_play() - the turn loop until victory, defeat or the turn limit
; (opt_max_turns, 0 = none). Pauses opt_delay ms after each turn.
game_play:
    sub rsp, 8
.loop:
    cmp qword [rel game_outcome], OUTCOME_NONE
    jne .done
    mov rax, [rel opt_max_turns]
    test rax, rax
    jz .play
    cmp [rel game_turn], rax
    jl .play
    mov qword [rel game_outcome], OUTCOME_TURNLIMIT
    jmp .done
.play:
    call play_turn
    mov rdi, [rel opt_delay]
    test rdi, rdi
    jle .loop
    call sleep_ms
    jmp .loop
.done:
    add rsp, 8
    ret

; ====================================================================== turn

; play_turn() - one turn: location and event, maybe a battle, regeneration,
; status line.
play_turn:
    sub rsp, 8
    inc qword [rel game_turn]
    PNL
    PS "--- Turn "
    PINT [rel game_turn]
    PS ` ---\n`
    call wander_around
    call check_death
    test rax, rax
    jz .done
    call rng_double
    comisd xmm0, [rel encounter_chance]
    jae .regen
    call encounter
    cmp qword [rel game_outcome], OUTCOME_NONE
    jne .done
    call check_death
    test rax, rax
    jz .done
.regen:
    mov rdi, [rel cur_location]
    call effects_regeneration
    mov rdi, rax
    call player_heal
    call status_line
.done:
    add rsp, 8
    ret

; wander_around() - random location; with EVENT_CHANCE one of its events.
wander_around:
    push rbx
    mov edi, LOCATION_COUNT
    call rng_int
    imul rbx, rax, L_SIZE
    lea rax, [rel location_table]
    add rbx, rax
    mov [rel cur_location], rbx
    call print_name
    PS " arrives at the "
    PSTR [rbx + L_NAME]
    PS ". "
    PSTR [rbx + L_DESC]
    PNL
    cmp qword [rbx + L_NEV], 0
    je .nothing
    call rng_double
    comisd xmm0, [rel event_chance]
    jae .nothing
    mov rdi, [rbx + L_NEV]
    call rng_int
    mov rcx, [rbx + L_EVS]
    imul rbx, [rcx + rax * 8], EV_SIZE
    lea rax, [rel event_table]
    add rbx, rax
    PSTR [rbx + EV_DESC]
    PNL
    mov rdi, rbx
    call effects_apply
    pop rbx
    ret
.nothing:
    PS `Nothing happens here.\n`
    pop rbx
    ret

; encounter() - a battle against a random mob or, after enough kills, the
; Demon King. Handles boss retreat, victory, weapon drops and level ups.
encounter:
    push rbx
    mov rax, [rel p_kills]
    cmp rax, [rel boss_kills]
    jl .regular
    lea rbx, [rel mob_table]
    add rbx, BOSS_INDEX * M_SIZE
    PS "The sky turns black. The "
    PSTR [rbx + M_NAME]
    PS ` blocks the way!\n`
    jmp .fight
.regular:
    mov edi, REGULAR_MOB_COUNT
    call rng_int
    lea rcx, [rel regular_mobs]
    imul rbx, [rcx + rax * 8], M_SIZE
    lea rax, [rel mob_table]
    add rbx, rax
.fight:
    mov rdi, rbx
    call mob_spawn
    call battle_fight
    test rax, rax
    jz .won
    cmp qword [rbx + M_BOSS], 0
    je .done
    mov rax, [rel p_kills]
    add rax, KILLS_PER_LEVEL
    mov [rel boss_kills], rax
    PS "The "
    PSTR [rbx + M_NAME]
    PS " laughs and vanishes. He will return when "
    call print_name
    PS ` has grown stronger.\n`
    jmp .done
.won:
    cmp qword [rbx + M_BOSS], 0
    je .regular_win
    call add_kill
    mov qword [rel game_outcome], OUTCOME_VICTORY
    PS "The "
    PSTR [rbx + M_NAME]
    PS " falls. The land is free, and songs about "
    call print_name
    PS ` will be sung for ages.\n`
    jmp .done
.regular_win:
    mov rdi, rbx
    call drop_loot
    call add_kill
    test rax, rax
    jz .done
    PS "Level up! "
    call print_name
    PS " is now level "
    PINT [rel p_level]
    PS " (max HP "
    PINT [rel p_max]
    PS `).\n`
.done:
    pop rbx
    ret

; drop_loot(rdi = mob template) - with DROP_CHANCE the mob leaves one of its
; weapons (never "Hand").
drop_loot:
    push rbx
    push r12
    sub rsp, 8
    mov rbx, rdi
    cmp qword [rbx + M_NW], 0
    je .done
    call rng_double
    comisd xmm0, [rel drop_chance]
    jae .done
    mov rdi, [rbx + M_NW]
    call rng_int
    mov rcx, [rbx + M_WS]
    mov r12, [rcx + rax * 8]
    cmp r12, HAND_INDEX
    je .done
    mov rdi, r12
    call player_add_weapon
    PSTR [rbx + M_NAME]
    PS " dropped "
    imul r12, r12, W_SIZE
    lea rax, [rel weapon_table]
    PSTR [rax + r12 + W_NAME]
    PS ". "
    call print_name
    PS " now wields "
    call print_primary_name
    PS `.\n`
.done:
    add rsp, 8
    pop r12
    pop rbx
    ret

; print_primary_name() - name of the primary weapon.
print_primary_name:
    mov rax, [rel p_primary]
    imul rax, [rax + S_IDX], W_SIZE
    lea rdi, [rel weapon_table]
    mov rdi, [rdi + rax + W_NAME]
    jmp out_str

; check_death() -> rax = 1 if the hero is alive. At health <= 0 a totem is
; used up (full health), else the hero respawns with half health if allowed,
; else the game is lost.
check_death:
    push rbx
    cmp qword [rel p_dead], 0
    jne .dead
    cmp qword [rel p_health], 0
    jg .alive
    ; totem: first item of the revival group with count > 0
    lea rbx, [rel p_items]
    mov rcx, [rbx]
    add rbx, 8
    lea rdx, [rel item_table]
.find:
    test rcx, rcx
    jz .no_totem
    imul rax, [rbx + S_IDX], I_SIZE
    cmp qword [rdx + rax + I_GROUP], GROUP_REVIVAL
    jne .find_next
    cmp qword [rbx + S_COUNT], 0
    jg .totem
.find_next:
    add rbx, S_SIZE
    dec rcx
    jmp .find
.totem:
    dec qword [rbx + S_COUNT]
    jnz .totem_heal
    lea rdi, [rel p_items]
    mov rsi, rbx
    call list_remove
.totem_heal:
    mov rax, [rel p_max]
    mov [rel p_health], rax
    PS "The Totem Of Undying shatters. "
    call print_name
    PS ` rises with full health!\n`
    jmp .alive
.no_totem:
    cmp qword [rel p_noresp], 0
    jne .die
    mov rax, [rel p_respawns]
    test rax, rax
    js .respawn
    cmp [rel p_deaths], rax
    jge .die
.respawn:
    inc qword [rel p_deaths]
    cvtsi2sd xmm0, [rel p_max]
    mulsd xmm0, [rel respawn_health]
    call java_round
    mov ecx, 1
    cmp rax, rcx
    cmovl rax, rcx
    mov [rel p_health], rax
    call print_name
    PS " died and respawns with half health"
    mov rax, [rel p_respawns]
    test rax, rax
    js .unlimited
    sub rax, [rel p_deaths]
    mov ecx, 0
    cmp rax, rcx
    cmovl rax, rcx
    mov rbx, rax
    PS " ("
    PINT rbx
    PS ` respawns left).\n`
    jmp .alive
.unlimited:
    PS `.\n`
    jmp .alive
.die:
    mov qword [rel p_health], 0
    mov qword [rel p_dead], 1
.dead:
    mov qword [rel game_outcome], OUTCOME_DEFEAT
    call print_name
    PS ` died. There is no coming back. The darkness wins.\n`
    xor eax, eax
    pop rbx
    ret
.alive:
    mov eax, 1
    pop rbx
    ret

; status_line() - "[Turn 12] Lv 4 | HP 1187/1331 | Iron Sword (231) | ..."
status_line:
    sub rsp, 8
    PS "[Turn "
    PINT [rel game_turn]
    PS "] Lv "
    PINT [rel p_level]
    PS " | HP "
    PINT [rel p_health]
    PS "/"
    PINT [rel p_max]
    PS " | "
    mov rdi, [rel p_primary]
    call print_weapon_entry
    PS " | Kills "
    PINT [rel p_kills]
    PS " | Deaths "
    PINT [rel p_deaths]
    PS " | Loot "
    call loot_count
    PINT rax
    PNL
    add rsp, 8
    ret

; game_summary() - the report at the end of the game.
game_summary:
    push rbx
    PNL
    call summary_rule
    PS "Result:       "
    mov rax, [rel game_outcome]
    lea rcx, [rel outcome_texts]
    PSTR [rcx + rax * 8]
    PNL
    PS "Name:         "
    call print_name
    PNL
    mov rbx, [rel p_diff]
    PS "Difficulty:   "
    PSTR [rbx + D_SLOGAN]
    PS " ("
    PSTR [rbx + D_DIFF]
    PS `)\n`
    PS "Turns:        "
    PINT [rel game_turn]
    PNL
    PS "Level:        "
    PINT [rel p_level]
    PNL
    PS "Kills:        "
    PINT [rel p_kills]
    PNL
    PS "Deaths:       "
    PINT [rel p_deaths]
    PNL
    PS "Loot:         "
    call loot_count
    PINT rax
    PNL
    PS "HP:           "
    PINT [rel p_health]
    PS "/"
    PINT [rel p_max]
    PNL
    PS "Weapon:       "
    mov rdi, [rel p_primary]
    call print_weapon_entry
    PNL
    PS "Weapons:      "
    lea rdi, [rel p_weapons]
    lea rsi, [rel weapon_table]
    mov edx, W_SIZE
    mov ecx, 1
    call print_list
    PNL
    PS "Enchantments: "
    lea rdi, [rel p_enchs]
    lea rsi, [rel enchantment_table]
    mov edx, E_SIZE
    xor ecx, ecx
    call print_list
    PNL
    PS "Items:        "
    lea rdi, [rel p_items]
    lea rsi, [rel item_table]
    mov edx, I_SIZE
    xor ecx, ecx
    call print_list
    PNL
    PS "Infos:        "
    lea rdi, [rel p_infos]
    lea rsi, [rel info_table]
    mov edx, I_SIZE
    xor ecx, ecx
    call print_list
    PNL
    call summary_rule
    pop rbx
    ret

; summary_rule() - a line of 44 "=".
summary_rule:
    push rbx
    mov ebx, 44
.loop:
    mov edi, '='
    call out_char
    dec ebx
    jnz .loop
    PNL
    pop rbx
    ret

section .rodata
one:              dq 1.0
level_hp_bonus:   dq LEVEL_HP_BONUS
level_up_heal:    dq LEVEL_UP_HEAL
respawn_health:   dq RESPAWN_HEALTH
encounter_chance: dq ENCOUNTER_CHANCE
event_chance:     dq EVENT_CHANCE
drop_chance:      dq DROP_CHANCE
hero_name:        db "Hero", 0
outcome_none:     db "-", 0
outcome_victory:  db "Victory - the final boss is defeated", 0
outcome_defeat:   db "Defeat - the hero is dead for good", 0
outcome_limit:    db "Turn limit reached - the journey ends here", 0
align 8
outcome_texts:    dq outcome_none, outcome_victory, outcome_defeat, outcome_limit
