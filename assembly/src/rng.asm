; rng.asm - the random number generator of the game and numeric helpers.
;
; All randomness of a game comes from one generator, seeded with --seed or,
; without it, from getrandom (fallback: the clock).
;
; Default build: splitmix64 (64 bit state, fast, good quality).
; Build with -DJAVA_RNG (make java-rng): the 48 bit LCG of java.util.Random.
; That variant draws exactly the same numbers as the Java version, so the
; output of both programs can be compared line by line for the same seed
; (tests/compare_java.sh). It is a development tool; the game uses splitmix64.

%define MODULE_RNG
%include "common.inc"

global rng_seed, rng_seed_default, rng_double, rng_int, java_round

section .bss
rng_state: resq 1
seed_buf:  resq 2

section .text

%ifndef JAVA_RNG
; ---------------------------------------------------------------- splitmix64

; rng_seed(rdi = seed) - starts the sequence for the seed.
rng_seed:
    mov [rel rng_state], rdi
    ret

; rng_next() -> rax = next 64 random bits (splitmix64).
rng_next:
    mov rax, 0x9E3779B97F4A7C15
    add rax, [rel rng_state]
    mov [rel rng_state], rax
    mov rdx, rax
    shr rdx, 30
    xor rax, rdx
    mov rdx, 0xBF58476D1CE4E5B9
    imul rax, rdx
    mov rdx, rax
    shr rdx, 27
    xor rax, rdx
    mov rdx, 0x94D049BB133111EB
    imul rax, rdx
    mov rdx, rax
    shr rdx, 31
    xor rax, rdx
    ret

; rng_double() -> xmm0 = uniform double in [0, 1) with 53 random bits.
rng_double:
    call rng_next
    shr rax, 11
    cvtsi2sd xmm0, rax
    mulsd xmm0, [rel two_pow_m53]
    ret

; rng_int(rdi = bound > 0) -> rax = uniform integer in [0, bound).
; Lemire's multiply-shift method with rejection, so there is no bias.
rng_int:
    push rbx
    push r12
    sub rsp, 8
    mov rbx, rdi
    call rng_next
    mul rbx                 ; rdx:rax = random * bound
    cmp rax, rbx
    jae .done
    mov r12, rbx            ; threshold = (2^64 - bound) mod bound
    neg r12
    mov rax, r12
    xor edx, edx
    div rbx
    mov r12, rdx
.retry:
    call rng_next
    mul rbx
    cmp rax, r12
    jb .retry
.done:
    mov rax, rdx
    add rsp, 8
    pop r12
    pop rbx
    ret

%else
; ------------------------------------------- java.util.Random (verification)

%define JAVA_MULT 0x5DEECE66D
%define JAVA_MASK 0xFFFFFFFFFFFF

; rng_seed(rdi = seed) - like new java.util.Random(seed).
rng_seed:
    mov rax, JAVA_MULT
    xor rax, rdi
    mov rdx, JAVA_MASK
    and rax, rdx
    mov [rel rng_state], rax
    ret

; java_next(edi = bits) -> rax = next(bits) of java.util.Random (bits <= 31).
java_next:
    mov rax, [rel rng_state]
    mov rdx, JAVA_MULT
    imul rax, rdx
    add rax, 0xB
    mov rdx, JAVA_MASK
    and rax, rdx
    mov [rel rng_state], rax
    mov ecx, 48
    sub ecx, edi
    shr rax, cl
    ret

; rng_double() -> xmm0 = nextDouble() of java.util.Random.
rng_double:
    push rbx
    mov edi, 26
    call java_next
    mov rbx, rax
    shl rbx, 27
    mov edi, 27
    call java_next
    add rax, rbx
    cvtsi2sd xmm0, rax
    mulsd xmm0, [rel two_pow_m53]
    pop rbx
    ret

; rng_int(rdi = bound > 0) -> rax = nextInt(bound) of java.util.Random.
rng_int:
    push rbx
    push r12
    sub rsp, 8
    mov rbx, rdi            ; bound
    mov edi, 31
    call java_next
    lea rcx, [rbx - 1]      ; m
    test rbx, rcx
    jnz .general
    imul rax, rbx           ; power of two: (bound * r) >> 31
    sar rax, 31
    jmp .done
.general:
    mov r12, rax            ; u
.loop:
    mov eax, r12d
    xor edx, edx
    div ebx                 ; edx = u % bound
    mov eax, r12d
    sub eax, edx
    lea ecx, [rbx - 1]
    add eax, ecx            ; u - r + m in 32 bit (wraps like a Java int)
    test eax, eax
    jns .found              ; Java: retry while the int result is negative
    mov edi, 31
    call java_next
    mov r12, rax
    jmp .loop
.found:
    mov eax, edx
.done:
    add rsp, 8
    pop r12
    pop rbx
    ret
%endif

; rng_seed_default() -> rax = a seed from getrandom (or the clock), also
; used to seed the generator.
rng_seed_default:
    sub rsp, 8
    mov eax, SYS_GETRANDOM
    lea rdi, [rel seed_buf]
    mov esi, 8
    xor edx, edx
    syscall
    cmp rax, 8
    je .have
    mov eax, SYS_CLOCK_GETTIME
    xor edi, edi            ; CLOCK_REALTIME
    lea rsi, [rel seed_buf]
    syscall
    mov rax, [rel seed_buf]
    imul rax, rax, 1000000000
    add rax, [rel seed_buf + 8]
    mov [rel seed_buf], rax
.have:
    mov rdi, [rel seed_buf]
    call rng_seed
    mov rax, [rel seed_buf]
    add rsp, 8
    ret

; java_round(xmm0 = double) -> rax = Math.round(x) of Java: floor(x + 0.5).
java_round:
    addsd xmm0, [rel one_half]
    cvttsd2si rax, xmm0     ; truncates toward zero
    cvtsi2sd xmm1, rax
    comisd xmm1, xmm0
    jbe .done               ; truncation of a negative non-integer: one less
    dec rax
.done:
    ret

section .rodata
two_pow_m53: dq 0x3CA0000000000000   ; 2^-53
one_half:    dq 0.5
