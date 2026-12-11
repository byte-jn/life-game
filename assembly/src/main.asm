; main.asm - entry point, command line options and the balance simulation
; (Java: Main, GameOptions, test/Simulation).
;
;   life-game [--seed N] [--delay MS] [--difficulty N] [--name X]
;             [--max-turns N] [--help]
;   life-game --simulate [--seed FIRST]     (hidden: win rate table)
;
; Invalid options print "Error: ..." and "Use --help ..." to stderr and end
; the program with exit code 1, like the Java version.

%define MODULE_MAIN
%include "common.inc"


global _start
global opt_seed, opt_has_seed, opt_delay, opt_difficulty, opt_name, opt_max_turns

%define SIM_RUNS      200
%define SIM_MAX_TURNS 200
%define INT_MAX       0x7FFFFFFF

section .data
opt_delay:      dq DEFAULT_DELAY_MS

section .bss
opt_seed:       resq 1
opt_has_seed:   resq 1
opt_difficulty: resq 1      ; 0 = ask
opt_name:       resq 1      ; 0 = difficulty name or ask
opt_max_turns:  resq 1      ; 0 = no limit
opt_simulate:   resq 1
argc:           resq 1
argv:           resq 1
cur_option:     resq 1      ; option being parsed, for error messages
cur_value:      resq 1
sim_wins:       resq 1
sim_defeats:    resq 1
sim_limits:     resq 1
sim_turns:      resq 1
sim_deaths:     resq 1

section .text

; _start - process entry: [rsp] = argc, [rsp + 8] = argv[0], ...
_start:
    mov rax, [rsp]
    mov [rel argc], rax
    lea rax, [rsp + 8]
    mov [rel argv], rax
    and rsp, -16
    call parse_options
    cmp qword [rel opt_simulate], 0
    je .game
    call simulate
    xor edi, edi
    call sys_exit
.game:
    xor ebx, ebx                ; difficulty entry, 0 = ask
    mov rdi, [rel opt_difficulty]
    test rdi, rdi
    jz .seed
    call find_difficulty
    mov rbx, rax
    test rax, rax
    jnz .seed
    lea rdi, [rel msg_error]
    call err_str
    lea rdi, [rel msg_unknown_difficulty]
    call err_str
    mov rdi, [rel opt_difficulty]
    call err_int
    lea rdi, [rel msg_newline]
    call err_str
    mov edi, 1
    call sys_exit
.seed:
    cmp qword [rel opt_has_seed], 0
    je .random_seed
    mov rdi, [rel opt_seed]
    call rng_seed
    jmp .run
.random_seed:
    call rng_seed_default
.run:
    mov rdi, rbx
    mov rsi, [rel opt_name]
    call game_run
    call game_summary
    xor edi, edi
    call sys_exit

; streq(rdi, rsi = zero terminated strings) -> rax = 1 if equal.
streq:
    movzx eax, byte [rdi]
    cmp al, [rsi]
    jne .no
    test al, al
    jz .yes
    inc rdi
    inc rsi
    jmp streq
.yes:
    mov eax, 1
    ret
.no:
    xor eax, eax
    ret

; MATCH "text", label - jumps to label if the current argument (rbx) is text.
%macro MATCH 2
  [section .rodata]
  %%s: db %1, 0
  __SECT__
    mov rdi, rbx
    lea rsi, [rel %%s]
    call streq
    test rax, rax
    jnz %2
%endmacro

; parse_options() - reads argv into the opt_* variables. Ends the program
; for --help (usage, exit 0) and for invalid options (exit 1).
parse_options:
    push rbx
    push r12
    push r13
    mov r12d, 1                 ; argument index
.loop:
    cmp r12, [rel argc]
    jae .done
    mov rax, [rel argv]
    mov rbx, [rax + r12 * 8]
    mov [rel cur_option], rbx
    MATCH "--help", .help
    MATCH "-h", .help
    MATCH "--seed", .seed
    MATCH "--delay", .delay
    MATCH "--difficulty", .difficulty
    MATCH "--name", .name
    MATCH "--max-turns", .max_turns
    MATCH "--simulate", .simulate
    lea rdi, [rel msg_unknown_option]
    mov rsi, rbx
    xor edx, edx
    call option_error
.help:
    lea rdi, [rel usage]
    call out_str
    xor edi, edi
    call sys_exit
.seed:
    call next_value
    mov rdi, rax
    call parse_number
    mov [rel opt_seed], rax
    mov qword [rel opt_has_seed], 1
    jmp .next
.delay:
    call next_value
    mov rdi, rax
    call parse_number
    mov rdi, rax
    xor esi, esi
    call at_least
    mov [rel opt_delay], rax
    jmp .next
.difficulty:
    call next_value
    mov rdi, rax
    mov esi, 1
    call parse_int
    mov [rel opt_difficulty], rax
    jmp .next
.name:
    call next_value
    mov [rel opt_name], rax
    jmp .next
.max_turns:
    call next_value
    mov rdi, rax
    xor esi, esi
    call parse_int
    mov [rel opt_max_turns], rax
    jmp .next
.simulate:
    mov qword [rel opt_simulate], 1
.next:
    inc r12
    jmp .loop
.done:
    pop r13
    pop r12
    pop rbx
    ret

; next_value() -> rax = the argument after the option (r12 is advanced).
; Uses r12 of parse_options. A missing value or one starting with "--" is
; an error.
next_value:
    inc r12
    cmp r12, [rel argc]
    jae .missing
    mov rax, [rel argv]
    mov rax, [rax + r12 * 8]
    cmp byte [rax], '-'
    jne .ok
    cmp byte [rax + 1], '-'
    je .missing
.ok:
    mov [rel cur_value], rax
    ret
.missing:
    sub rsp, 8
    mov rdi, [rel cur_option]
    lea rsi, [rel msg_needs_value]
    mov edx, 1
    call option_error

; parse_number(rdi = text) -> rax = 64 bit number, error if not a number.
parse_number:
    sub rsp, 8
    call parse_long
    test rdx, rdx
    jz .bad
    add rsp, 8
    ret
.bad:
    mov rdi, [rel cur_option]
    lea rsi, [rel msg_expects_number]
    mov edx, 2
    call option_error

; at_least(rdi = value, rsi = minimum) -> rax = value, error if smaller.
at_least:
    cmp rdi, rsi
    jl .small
    mov rax, rdi
    ret
.small:
    sub rsp, 8
    mov [rel cur_value], rsi
    mov rdi, [rel cur_option]
    lea rsi, [rel msg_at_least]
    mov edx, 3
    call option_error

; parse_int(rdi = text, rsi = minimum) -> rax = number that fits into a
; Java int and is >= minimum.
parse_int:
    push rbx
    mov rbx, rsi
    call parse_number
    mov rdi, rax
    mov rsi, rbx
    call at_least
    cmp rax, INT_MAX
    jg .large
    pop rbx
    ret
.large:
    mov rdi, [rel cur_option]
    lea rsi, [rel msg_too_large]
    mov edx, 4
    call option_error

; option_error(rdi = first text, rsi = second text, rdx = kind) - prints
; "Error: <rdi><rsi>..." and the --help hint to stderr, exit code 1.
;   kind 0: "Unknown option " + rsi          (rdi = message)
;   kind 1: rdi + " needs a value"
;   kind 2: rdi + " expects a number, got '" + value + "'"
;   kind 3: rdi + " must be at least " + minimum (cur_value)
;   kind 4: rdi + " is too large: " + value
option_error:
    and rsp, -16
    mov rbx, rdi
    mov r12, rsi
    mov r13, rdx
    lea rdi, [rel msg_error]
    call err_str
    mov rdi, rbx
    call err_str
    mov rdi, r12
    call err_str
    cmp r13, 2
    je .quoted
    cmp r13, 3
    je .number
    cmp r13, 4
    je .value
    jmp .hint
.quoted:
    mov rdi, [rel cur_value]
    call err_str
    lea rdi, [rel msg_quote]
    call err_str
    jmp .hint
.number:
    mov rdi, [rel cur_value]
    call err_int
    jmp .hint
.value:
    mov rdi, [rel cur_value]
    call err_str
.hint:
    lea rdi, [rel msg_hint]
    call err_str
    mov edi, 1
    call sys_exit

; ================================================================ simulation

; simulate() - plays SIM_RUNS games per difficulty (seeds first..first+199,
; no delay, at most SIM_MAX_TURNS turns, no output) and prints the table.
simulate:
    push rbx
    push r12
    push r13
    push r14
    push r15
    mov r14, 1                  ; first seed
    cmp qword [rel opt_has_seed], 0
    je .header
    mov r14, [rel opt_seed]
.header:
    mov qword [rel opt_delay], 0
    mov qword [rel opt_max_turns], SIM_MAX_TURNS
    PS `| Difficulty | Wins | Defeats | Turn limit | Win rate | Avg turns | Avg deaths |\n`
    PS `|---|---|---|---|---|---|---|\n`
    lea rbx, [rel difficulty_table]
    mov r15d, DIFFICULTY_COUNT
.difficulty:
    xor eax, eax
    mov [rel sim_wins], rax
    mov [rel sim_defeats], rax
    mov [rel sim_limits], rax
    mov [rel sim_turns], rax
    mov [rel sim_deaths], rax
    xor r12d, r12d              ; run
.run:
    lea rdi, [r14 + r12]
    call rng_seed
    mov rdi, rbx
    call game_init
    lea rax, [rel sim_name]
    mov [rel p_name], rax
    mov byte [rel out_quiet], 1
    call game_play
    mov byte [rel out_quiet], 0
    mov rax, [rel game_turn]
    add [rel sim_turns], rax
    mov rax, [rel p_deaths]
    add [rel sim_deaths], rax
    mov rax, [rel game_outcome]
    cmp rax, OUTCOME_VICTORY
    jne .not_won
    inc qword [rel sim_wins]
    jmp .counted
.not_won:
    cmp rax, OUTCOME_DEFEAT
    jne .limit
    inc qword [rel sim_defeats]
    jmp .counted
.limit:
    inc qword [rel sim_limits]
.counted:
    inc r12
    cmp r12, SIM_RUNS
    jb .run
    ; | 3 Do or die | 124 | 76 | 0 | 62.0 % | 75 | 3.4 |
    PS "| "
    PINT [rbx + D_CODE]
    PS " "
    PSTR [rbx + D_SLOGAN]
    PS " | "
    PINT [rel sim_wins]
    PS " | "
    PINT [rel sim_defeats]
    PS " | "
    PINT [rel sim_limits]
    PS " | "
    mov rdi, [rel sim_wins]
    imul rdi, rdi, 1000         ; tenths of a percent
    call print_tenths
    PS " % | "
    mov rax, [rel sim_turns]    ; average turns, rounded half up
    lea rax, [rax * 2 + SIM_RUNS]
    xor edx, edx
    mov ecx, SIM_RUNS * 2
    div rcx
    PINT rax
    PS " | "
    mov rdi, [rel sim_deaths]
    imul rdi, rdi, 10
    call print_tenths
    PS ` |\n`
    add rbx, D_SIZE
    dec r15d
    jnz .difficulty
    pop r15
    pop r14
    pop r13
    pop r12
    pop rbx
    ret

; print_tenths(rdi = value x 10 x SIM_RUNS) - prints value with one decimal,
; rounded half up.
print_tenths:
    push rbx
    lea rax, [rdi * 2 + SIM_RUNS]
    xor edx, edx
    mov ecx, SIM_RUNS * 2
    div rcx                     ; rax = tenths
    xor edx, edx
    mov ecx, 10
    div rcx
    mov rbx, rdx
    PINT rax
    PS "."
    PINT rbx
    pop rbx
    ret

section .rodata
usage:
    db `Usage: life-game [options]\n`
    db `\n`
    db `life-game is an auto-battler: choose a difficulty and watch the hero.\n`
    db `\n`
    db `Options:\n`
    db `  --seed N         random seed, the same seed replays the same game\n`
    db `  --delay MS       pause after each turn in milliseconds (default 300)\n`
    db `  --difficulty N   difficulty code 1-5, skips the question\n`
    db `  --name X         hero name, skips the question\n`
    db `  --max-turns N    end the game after N turns (default: no limit)\n`
    db `  --help           show this help\n`, 0
msg_error:              db "Error: ", 0
msg_unknown_option:     db "Unknown option ", 0
msg_needs_value:        db " needs a value", 0
msg_expects_number:     db " expects a number, got '", 0
msg_quote:              db "'", 0
msg_at_least:           db " must be at least ", 0
msg_too_large:          db " is too large: ", 0
msg_hint:               db `\nUse --help for the list of options.\n`, 0
msg_unknown_difficulty: db "Unknown difficulty ", 0
msg_newline:            db `\n`, 0
sim_name:               db "Sim", 0
