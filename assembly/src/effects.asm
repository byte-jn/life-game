; effects.asm - event effects and the passive effects of infos (Java: Effects).
;
;   lose_health       damage, reduced by "Hidden Path" (x 0.5) and "Bandit Rumor" (x 0.75)
;   heal              health, never above the maximum
;   gain_item         value x a random item of the effect's group
;   gain_info         value x a random info of the group the hero does not know yet
;   gain_weapon       value x a random lootable weapon
;   gain_enchantment  value x a random enchantment
; "Safe Rest" doubles the regeneration in the village.

%define MODULE_EFFECTS
%include "common.inc"

global effects_apply, effects_regeneration

section .bss
candidates: resq (ITEM_COUNT + INFO_COUNT + 1)   ; template indices to pick from
cand_count: resq 1

section .text

; knows_info(rdi = info index) -> rax = 1 if the hero knows the info.
knows_info:
    mov rsi, rdi
    lea rdi, [rel p_infos]
    call list_find
    test rax, rax
    setnz al
    movzx eax, al
    ret

; print_hero() - the hero name
print_hero:
    mov rdi, [rel p_name]
    jmp out_str

; effects_regeneration(rdi = location entry) -> rax = health regenerated
; this turn: regenerationRate, x 2 in the village with "Safe Rest".
effects_regeneration:
    push rbx
    mov rbx, [rel p_regen]
    cmp qword [rdi + L_VILLAGE], 0
    je .done
    mov edi, INFO_SAFE_REST
    call knows_info
    test rax, rax
    jz .done
    cvtsi2sd xmm0, rbx
    mulsd xmm0, [rel safe_rest]
    call java_round
    mov rbx, rax
.done:
    mov rax, rbx
    pop rbx
    ret

; reduced_damage(rdi = damage) -> rax = damage after the info reductions.
reduced_damage:
    push rbx
    sub rsp, 16
    mov rbx, rdi
    movsd xmm0, [rel one]
    movsd [rsp], xmm0
    mov edi, INFO_HIDDEN_PATH
    call knows_info
    test rax, rax
    jz .bandit
    movsd xmm0, [rsp]
    mulsd xmm0, [rel hidden_path]
    movsd [rsp], xmm0
.bandit:
    mov edi, INFO_BANDIT_RUMOR
    call knows_info
    test rax, rax
    jz .apply
    movsd xmm0, [rsp]
    mulsd xmm0, [rel bandit_rumor]
    movsd [rsp], xmm0
.apply:
    cvtsi2sd xmm0, rbx
    mulsd xmm0, [rsp]
    call java_round
    add rsp, 16
    pop rbx
    ret

; effects_apply(rdi = event entry) - applies the event's effect to the hero.
effects_apply:
    push rbx
    push r12
    push r13
    mov rbx, rdi
    mov r12, [rbx + EV_VALUE]
    mov rax, [rbx + EV_KIND]
    cmp rax, EFFECT_LOSE_HEALTH
    je .lose_health
    cmp rax, EFFECT_HEAL
    je .heal
    ; the gain effects repeat max(1, value) times
    mov r13, r12
    cmp r13, 1
    jge .repeat
    mov r13d, 1
.repeat:
    mov rdi, rbx
    cmp qword [rbx + EV_KIND], EFFECT_GAIN_ITEM
    jne .not_item
    call gain_item
    jmp .again
.not_item:
    cmp qword [rbx + EV_KIND], EFFECT_GAIN_INFO
    jne .not_info
    call gain_info
    jmp .again
.not_info:
    cmp qword [rbx + EV_KIND], EFFECT_GAIN_WEAPON
    jne .not_weapon
    call gain_weapon
    jmp .again
.not_weapon:
    call gain_enchantment
.again:
    dec r13
    jnz .repeat
    jmp .done

.lose_health:
    mov rdi, r12
    call reduced_damage
    xor ecx, ecx
    test rax, rax
    cmovs rax, rcx
    mov r13, rax                ; reduced damage
    mov rcx, [rel p_health]
    sub rcx, rax
    mov edx, 0
    cmovl rcx, rdx
    mov [rel p_health], rcx
    call print_hero
    cmp r13, r12
    jge .full_loss
    PS " knows the area and loses only "
    PINT r13
    PS " health instead of "
    PINT r12
    PS `.\n`
    jmp .done
.full_loss:
    PS " loses "
    PINT r13
    PS ` health.\n`
    jmp .done

.heal:
    mov r13, [rel p_health]
    mov rdi, r12
    xor ecx, ecx
    test rdi, rdi
    cmovs rdi, rcx
    call player_heal
    call print_hero
    PS " recovers "
    mov rax, [rel p_health]
    sub rax, r13
    PINT rax
    PS ` health.\n`

.done:
    pop r13
    pop r12
    pop rbx
    ret

; gain_item(rdi = event) - a random item of the event's group (all items
; without group) is added; equal items stack.
gain_item:
    push rbx
    push r12
    sub rsp, 8
    mov r8, [rdi + EV_GROUP]
    xor ecx, ecx                ; item index
    xor edx, edx                ; candidates found
    lea rsi, [rel item_table]
    lea rdi, [rel candidates]
.collect:
    cmp rcx, ITEM_COUNT
    jae .pick
    cmp r8, -1
    je .take
    cmp [rsi + I_GROUP], r8
    jne .skip
.take:
    mov [rdi + rdx * 8], rcx
    inc rdx
.skip:
    add rsi, I_SIZE
    inc rcx
    jmp .collect
.pick:
    test rdx, rdx
    jz .done
    mov rdi, rdx
    call rng_int
    lea rcx, [rel candidates]
    mov rbx, [rcx + rax * 8]
    lea rdi, [rel p_items]
    mov rsi, rbx
    call list_add
    call print_hero
    PS " finds: "
    imul rbx, rbx, I_SIZE
    lea rax, [rel item_table]
    PSTR [rax + rbx + I_NAME]
    PNL
.done:
    add rsp, 8
    pop r12
    pop rbx
    ret

; gain_info(rdi = event) - teaches a random info of the group that the hero
; does not know yet (infos do not stack).
gain_info:
    push rbx
    push r12
    push r13
    mov r12, [rdi + EV_GROUP]
    xor ebx, ebx                ; info index
    mov qword [rel cand_count], 0
.collect:
    cmp rbx, INFO_COUNT
    jae .pick
    imul rax, rbx, I_SIZE
    lea rcx, [rel info_table]
    cmp r12, -1
    je .unknown
    cmp [rcx + rax + I_GROUP], r12
    jne .skip
.unknown:
    mov rdi, rbx
    call knows_info
    test rax, rax
    jnz .skip
    mov rax, [rel cand_count]
    lea rcx, [rel candidates]
    mov [rcx + rax * 8], rbx
    inc qword [rel cand_count]
.skip:
    inc rbx
    jmp .collect
.pick:
    mov rdi, [rel cand_count]
    test rdi, rdi
    jnz .learn
    call print_hero
    PS ` has heard it all before.\n`
    jmp .done
.learn:
    call rng_int
    lea rcx, [rel candidates]
    mov rbx, [rcx + rax * 8]
    lea rdi, [rel p_infos]
    mov rsi, rbx
    call list_add
    call print_hero
    PS " learns: "
    imul rbx, rbx, I_SIZE
    lea r13, [rel info_table]
    add rbx, r13
    PSTR [rbx + I_NAME]
    PS " - "
    PSTR [rbx + I_DESC]
    PNL
.done:
    pop r13
    pop r12
    pop rbx
    ret

; gain_weapon(rdi = event) - a random lootable weapon; the best weapon
; becomes primary.
gain_weapon:
    push rbx
    mov edi, LOOTABLE_COUNT
    call rng_int
    lea rcx, [rel lootable_weapons]
    mov rbx, [rcx + rax * 8]
    mov rdi, rbx
    call player_add_weapon
    call print_hero
    PS " finds a weapon: "
    imul rbx, rbx, W_SIZE
    lea rax, [rel weapon_table]
    PSTR [rax + rbx + W_NAME]
    PS ". Primary weapon: "
    mov rax, [rel p_primary]
    imul rax, [rax + S_IDX], W_SIZE
    lea rcx, [rel weapon_table]
    PSTR [rcx + rax + W_NAME]
    PNL
    pop rbx
    ret

; gain_enchantment(rdi = event) - a random enchantment; equal ones stack.
gain_enchantment:
    push rbx
    mov edi, ENCHANTMENT_COUNT
    call rng_int
    mov rsi, rax
    lea rdi, [rel p_enchs]
    call list_add
    mov rbx, rax
    call print_hero
    PS " gains an enchantment: "
    imul rax, [rbx + S_IDX], E_SIZE
    lea rcx, [rel enchantment_table]
    mov rdi, [rcx + rax + E_NAME]
    mov rsi, [rbx + S_COUNT]
    call print_entry
    PNL
    pop rbx
    ret

section .rodata
one:          dq 1.0
hidden_path:  dq HIDDEN_PATH_FACTOR
bandit_rumor: dq BANDIT_RUMOR_FACTOR
safe_rest:    dq SAFE_REST_FACTOR
