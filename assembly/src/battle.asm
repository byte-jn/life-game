; battle.asm - the mob and the time based battle (Java: MobEntity, Battle).
;
; Each side attacks in the rhythm of its weapon's cool down, the hero first.
; Damage = weapon damage x enchantment factor x multiplier x random 0.9-1.1
; (hero: level factor, mob: enemy damage multiplier of the difficulty).
; Every hit wears the weapon by 1 / durability factor; a broken weapon is
; replaced (spare copy, best remaining weapon or "Hand"). The mob
; regenerates regenerationRate / 10 health per second of battle time.
; Battle variables are globals (the battle is never nested).

%define MODULE_BATTLE
%include "common.inc"

global mob_spawn, battle_fight, mob_tmpl, mob_health, mob_max

%define WON  0
%define LOST 1
%define FLED 2

section .bss
mob_tmpl:     resq 1        ; mob_table entry
mob_health:   resq 1
mob_max:      resq 1
mob_regen:    resq 1
mob_weapon:   resq 1        ; current weapon entry (in mob_weapons or mob_hand)
mob_weapons:  resb LIST_BYTES(WEAPON_COUNT)
mob_enchs:    resb LIST_BYTES(ENCHANTMENT_COUNT)
mob_hand:     resb S_SIZE   ; "Hand" when the mob has no weapon left
b_time:       resq 1        ; doubles: battle time, next hits, regeneration
b_next_hero:  resq 1
b_next_mob:   resq 1
b_regen_buf:  resq 1
b_now:        resq 1
b_broken:     resq 1        ; template index of a weapon that just broke

section .text

; mob_spawn(rdi = mob_table entry) - fresh mob for the hero's level: health
; x (1 + MOB_LEVEL_SCALING x (level - 1)), weapons and enchantments copied.
mob_spawn:
    push rbx
    push r12
    push r13
    mov rbx, rdi
    mov [rel mob_tmpl], rdi
    mov rax, [rel p_level]
    dec rax
    cvtsi2sd xmm1, rax
    mulsd xmm1, [rel mob_scaling]
    movsd xmm2, [rel one]
    addsd xmm2, xmm1
    cvtsi2sd xmm0, [rbx + M_HEALTH]
    mulsd xmm0, xmm2
    call java_round
    mov [rel mob_health], rax
    mov [rel mob_max], rax
    mov rax, [rbx + M_REGEN]
    mov [rel mob_regen], rax
    mov qword [rel mob_weapons], 0
    mov qword [rel mob_enchs], 0
    ; weapons (fresh copies with full durability, equal names stack)
    mov r12, [rbx + M_WS]
    mov r13, [rbx + M_NW]
.weapons:
    test r13, r13
    jz .enchs
    lea rdi, [rel mob_weapons]
    mov rsi, [r12]
    call list_add
    test rdx, rdx
    jz .next_weapon
    imul rcx, [r12], W_SIZE
    lea rdx, [rel weapon_table]
    mov rcx, [rdx + rcx + W_DUR]
    mov [rax + S_DUR], rcx
.next_weapon:
    add r12, 8
    dec r13
    jmp .weapons
.enchs:
    mov r12, [rbx + M_ES]
    mov r13, [rbx + M_NE]
.ench_loop:
    test r13, r13
    jz .hand
    lea rdi, [rel mob_enchs]
    mov rsi, [r12]
    call list_add
    add r12, 8
    dec r13
    jmp .ench_loop
.hand:
    lea rax, [rel mob_hand]
    mov qword [rax + S_IDX], HAND_INDEX
    mov qword [rax + S_COUNT], 1
    mov rcx, [rel weapon_table + HAND_INDEX * W_SIZE + W_DUR]
    mov [rax + S_DUR], rcx
    call first_mob_weapon
    pop r13
    pop r12
    pop rbx
    ret

; first_mob_weapon() - mob_weapon = first weapon of the mob or "Hand".
first_mob_weapon:
    lea rax, [rel mob_weapons + 8]
    cmp qword [rel mob_weapons], 0
    jne .set
    lea rax, [rel mob_hand]
.set:
    mov [rel mob_weapon], rax
    ret

; ench_factor(rdi = enchantment list, rsi = field offset E_DMGF/E_DURF/E_CDF)
; -> xmm0 = product of all factors, each to the power of its count.
ench_factor:
    movsd xmm0, [rel one]
    mov rcx, [rdi]
    add rdi, 8
    lea rdx, [rel enchantment_table]
.loop:
    test rcx, rcx
    jz .done
    imul rax, [rdi + S_IDX], E_SIZE
    add rax, rdx
    movsd xmm1, [rax + rsi]     ; factor
    movsd xmm2, [rel one]       ; factor ^ count by repeated multiplication
    mov r8, [rdi + S_COUNT]
.pow:
    test r8, r8
    jz .mul
    mulsd xmm2, xmm1
    dec r8
    jmp .pow
.mul:
    mulsd xmm0, xmm2
    add rdi, S_SIZE
    dec rcx
    jmp .loop
.done:
    ret

; damage(rdi = weapon entry, rsi = enchantment list, xmm0 = multiplier)
; -> rax = damage of one hit, at least 1.
damage:
    push rbx
    push r12
    sub rsp, 24
    mov rbx, rdi
    mov r12, rsi
    movsd [rsp], xmm0
    call rng_double
    movsd xmm1, [rel spread_max]
    subsd xmm1, [rel spread_min]
    mulsd xmm0, xmm1
    addsd xmm0, [rel spread_min]
    movsd [rsp + 8], xmm0       ; spread
    mov rdi, r12
    mov esi, E_DMGF
    call ench_factor
    imul rax, [rbx + S_IDX], W_SIZE
    lea rcx, [rel weapon_table]
    movsd xmm1, [rcx + rax + W_DMG]
    mulsd xmm1, xmm0            ; damage x enchantments
    mulsd xmm1, [rsp]           ; x multiplier
    mulsd xmm1, [rsp + 8]       ; x spread
    movapd xmm0, xmm1
    call java_round
    mov ecx, 1
    cmp rax, rcx
    cmovl rax, rcx
    add rsp, 24
    pop r12
    pop rbx
    ret

; wear_amount(rdi = enchantment list) -> xmm0 = 1 / max(0.01, durability factor)
wear_amount:
    sub rsp, 8
    mov esi, E_DURF
    call ench_factor
    maxsd xmm0, [rel min_durability]
    movsd xmm1, [rel one]
    divsd xmm1, xmm0
    movapd xmm0, xmm1
    add rsp, 8
    ret

; cool_down(rdi = weapon entry, rsi = enchantment list)
; -> xmm0 = max(0.1, cool down x cool down factor)
cool_down:
    push rbx
    mov rbx, rdi
    mov rdi, rsi
    mov esi, E_CDF
    call ench_factor
    imul rax, [rbx + S_IDX], W_SIZE
    lea rcx, [rel weapon_table]
    movsd xmm1, [rcx + rax + W_CD]
    mulsd xmm1, xmm0
    maxsd xmm1, [rel min_cool_down]
    movapd xmm0, xmm1
    pop rbx
    ret

; wear(rdi = weapon entry, xmm0 = amount) -> rax = 1 if the last copy broke.
; A broken copy is replaced by the next one (count - 1, full durability).
wear:
    imul rax, [rdi + S_IDX], W_SIZE
    lea rcx, [rel weapon_table]
    movsd xmm2, [rcx + rax + W_DUR]     ; max durability
    xorpd xmm1, xmm1
    comisd xmm1, xmm2
    ja .intact                          ; unbreakable
    movsd xmm1, [rdi + S_DUR]
    subsd xmm1, xmm0
    movsd [rdi + S_DUR], xmm1
    comisd xmm1, [rel epsilon]
    ja .intact
    mov rax, [rdi + S_COUNT]
    dec rax
    jle .gone
    mov [rdi + S_COUNT], rax
    movsd [rdi + S_DUR], xmm2
.intact:
    xor eax, eax
    ret
.gone:
    mov qword [rdi + S_COUNT], 0
    mov qword [rdi + S_DUR], 0
    mov eax, 1
    ret

; print_weapon_name(rdi = weapon template index)
print_weapon_name:
    imul rdi, rdi, W_SIZE
    lea rax, [rel weapon_table]
    mov rdi, [rax + rdi + W_NAME]
    jmp out_str

; print_names() - helpers for the battle lines
print_hero:
    mov rdi, [rel p_name]
    jmp out_str
print_mob:
    mov rax, [rel mob_tmpl]
    mov rdi, [rax + M_NAME]
    jmp out_str

; battle_fight() -> rax = 0 won, 1 lost, 2 fled (time limit). The hero
; fights the spawned mob until one of them has no health left.
battle_fight:
    push rbx
    push r12
    sub rsp, 8
    ; "Test (1000 HP, Sword) fights zombie (150 HP, Stone Axe)"
    call print_hero
    PS " ("
    PINT [rel p_health]
    PS " HP, "
    mov rax, [rel p_primary]
    mov rdi, [rax + S_IDX]
    call print_weapon_name
    PS ") fights "
    call print_mob
    PS " ("
    PINT [rel mob_health]
    PS " HP, "
    mov rax, [rel mob_weapon]
    mov rdi, [rax + S_IDX]
    call print_weapon_name
    PS `)\n`
    xorpd xmm0, xmm0
    movsd [rel b_time], xmm0
    movsd [rel b_next_hero], xmm0
    movsd [rel b_next_mob], xmm0
    movsd [rel b_regen_buf], xmm0

.loop:
    cmp qword [rel p_health], 0
    jle .finished
    cmp qword [rel mob_health], 0
    jle .finished
    ; whose turn: the hero on equal times
    movsd xmm0, [rel b_next_hero]
    movsd xmm1, [rel b_next_mob]
    xor ebx, ebx                ; rbx = 1 for the hero's turn
    comisd xmm0, xmm1
    ja .mob_time
    mov ebx, 1
    jmp .have_time
.mob_time:
    movapd xmm0, xmm1
.have_time:
    movsd [rel b_now], xmm0
    comisd xmm0, [rel max_seconds]
    jbe .regenerate
    call print_hero
    PS " is exhausted and retreats from "
    call print_mob
    PS `.\n`
    mov eax, FLED
    jmp .ret

.regenerate:
    ; regenBuffer += (now - time) * regenerationRate / 10
    subsd xmm0, [rel b_time]
    cvtsi2sd xmm1, [rel mob_regen]
    mulsd xmm0, xmm1
    divsd xmm0, [rel regen_divisor]
    addsd xmm0, [rel b_regen_buf]
    movsd xmm1, [rel b_now]
    movsd [rel b_time], xmm1
    cvttsd2si rax, xmm0
    test rax, rax
    jle .no_regen
    cvtsi2sd xmm1, rax
    subsd xmm0, xmm1
    add rax, [rel mob_health]
    mov rcx, [rel mob_max]
    cmp rax, rcx
    cmovg rax, rcx
    mov [rel mob_health], rax
.no_regen:
    movsd [rel b_regen_buf], xmm0
    test rbx, rbx
    jz .mob_hits

    ; ---- the hero hits
    mov rax, [rel p_level]      ; level factor 1 + 0.05 x (level - 1)
    dec rax
    cvtsi2sd xmm1, rax
    mulsd xmm1, [rel level_damage]
    movsd xmm0, [rel one]
    addsd xmm0, xmm1
    mov rdi, [rel p_primary]
    lea rsi, [rel p_enchs]
    call damage
    mov rcx, [rel mob_health]
    sub rcx, rax
    mov edx, 0
    cmovl rcx, rdx
    mov [rel mob_health], rcx
    mov r12, rax
    PS "  "
    call print_hero
    PS " hits with "
    mov rax, [rel p_primary]
    mov rdi, [rax + S_IDX]
    call print_weapon_name
    PS " for "
    PINT r12
    PS " ("
    call print_mob
    PS " "
    PINT [rel mob_health]
    PS ` HP)\n`
    lea rdi, [rel p_enchs]
    call wear_amount
    mov rdi, [rel p_primary]
    mov rax, [rdi + S_IDX]
    mov [rel b_broken], rax
    call wear
    test rax, rax
    jz .hero_next
    PS "  "
    mov rdi, [rel b_broken]
    call print_weapon_name
    PS ` breaks!\n`
    mov rdi, [rel p_primary]
    call player_remove_weapon
    PS "  "
    call print_hero
    PS " now uses "
    mov rax, [rel p_primary]
    mov rdi, [rax + S_IDX]
    call print_weapon_name
    PS `.\n`
.hero_next:
    mov rdi, [rel p_primary]
    lea rsi, [rel p_enchs]
    call cool_down
    addsd xmm0, [rel b_now]
    movsd [rel b_next_hero], xmm0
    jmp .loop

    ; ---- the mob hits
.mob_hits:
    movsd xmm0, [rel p_edm]
    mov rdi, [rel mob_weapon]
    lea rsi, [rel mob_enchs]
    call damage
    mov rcx, [rel p_health]
    sub rcx, rax
    mov edx, 0
    cmovl rcx, rdx
    mov [rel p_health], rcx
    mov r12, rax
    PS "  "
    call print_mob
    PS " hits with "
    mov rax, [rel mob_weapon]
    mov rdi, [rax + S_IDX]
    call print_weapon_name
    PS " for "
    PINT r12
    PS " ("
    call print_hero
    PS " "
    PINT [rel p_health]
    PS ` HP)\n`
    lea rdi, [rel mob_enchs]
    call wear_amount
    mov rdi, [rel mob_weapon]
    mov rax, [rdi + S_IDX]
    mov [rel b_broken], rax
    call wear
    test rax, rax
    jz .mob_next
    PS "  "
    call print_mob
    PS "'s "
    mov rdi, [rel b_broken]
    call print_weapon_name
    PS ` breaks!\n`
    mov rsi, [rel mob_weapon]
    lea rax, [rel mob_hand]
    cmp rsi, rax
    je .mob_first               ; "Hand" is not in the list (never breaks)
    lea rdi, [rel mob_weapons]
    call list_remove
.mob_first:
    call first_mob_weapon
.mob_next:
    mov rdi, [rel mob_weapon]
    lea rsi, [rel mob_enchs]
    call cool_down
    addsd xmm0, [rel b_now]
    movsd [rel b_next_mob], xmm0
    jmp .loop

.finished:
    PS "  "
    cmp qword [rel mob_health], 0
    jg .lost
    call print_hero
    PS " defeats "
    call print_mob
    mov ebx, WON
    jmp .after
.lost:
    call print_mob
    PS " defeats "
    call print_hero
    mov ebx, LOST
.after:
    PS " after "
    movsd xmm0, [rel b_time]
    call out_fixed1
    PS ` s of battle.\n`
    mov eax, ebx
.ret:
    add rsp, 8
    pop r12
    pop rbx
    ret

section .rodata
one:            dq 1.0
mob_scaling:    dq MOB_LEVEL_SCALING
level_damage:   dq LEVEL_DAMAGE_BONUS
spread_min:     dq DAMAGE_SPREAD_MIN
spread_max:     dq DAMAGE_SPREAD_MAX
regen_divisor:  dq MOB_REGEN_DIVISOR
max_seconds:    dq MAX_BATTLE_SECONDS
min_durability: dq 0.01
min_cool_down:  dq 0.1
epsilon:        dq 1e-9
