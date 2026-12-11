; io.asm - console input and output with raw Linux syscalls.
;
; Output to stdout is buffered (out_buf) and written with out_flush; the
; buffer is flushed automatically when it is full, before reading input,
; before sleeping, before writing to stderr and at exit.
; With out_quiet = 1 every out_* routine discards its output (simulation).
; Input from stdin is read in blocks and split into lines by read_line.

%define MODULE_IO
%include "common.inc"

%define OUT_CAP 8192
%define IN_CAP  4096

global out_str, out_int, out_char, out_nl, out_fixed1, out_flush, out_quiet
global err_str, err_int, err_flush, read_line, sleep_ms, sys_exit
global parse_long, trim, is_blank

section .bss
out_buf:  resb OUT_CAP
out_len:  resq 1
in_buf:   resb IN_CAP
in_pos:   resq 1
in_len:   resq 1
in_eof:   resq 1
num_buf:  resb 32
ts_req:   resq 2
ts_rem:   resq 2

section .data
out_quiet: db 0             ; 1 = discard all stdout output

section .text

; out_flush() - writes the buffered output to stdout (fd 1).
; Partial writes are continued; on a write error the rest is dropped.
out_flush:
    push rbx
    push r12
    sub rsp, 8
    lea rbx, [rel out_buf]
    mov r12, [rel out_len]
.loop:
    test r12, r12
    jle .done
    mov eax, SYS_WRITE
    mov edi, 1
    mov rsi, rbx
    mov rdx, r12
    syscall
    cmp rax, -4             ; EINTR: try again
    je .loop
    test rax, rax
    jle .done               ; error or nothing written: give up
    add rbx, rax
    sub r12, rax
    jmp .loop
.done:
    mov qword [rel out_len], 0
    add rsp, 8
    pop r12
    pop rbx
    ret

; out_char(dil) - appends one byte to the output buffer.
out_char:
    cmp byte [rel out_quiet], 0
    jne .ret
    mov rax, [rel out_len]
    cmp rax, OUT_CAP
    jb .store
    push rdi
    call out_flush
    pop rdi
    xor eax, eax
.store:
    lea rdx, [rel out_buf]
    mov [rdx + rax], dil
    inc rax
    mov [rel out_len], rax
.ret:
    ret

; out_nl() - appends a line break.
out_nl:
    mov edi, 10
    jmp out_char

; out_str(rdi = zero terminated string) - appends the string.
out_str:
    cmp byte [rel out_quiet], 0
    jne .ret
    push rbx
    mov rbx, rdi
.loop:
    movzx edi, byte [rbx]
    test dil, dil
    jz .done
    mov rax, [rel out_len]
    cmp rax, OUT_CAP
    jb .store
    call out_flush          ; clobbers rdi: load the byte again
    movzx edi, byte [rbx]
    xor eax, eax
.store:
    lea rdx, [rel out_buf]
    mov [rdx + rax], dil
    inc rax
    mov [rel out_len], rax
    inc rbx
    jmp .loop
.done:
    pop rbx
.ret:
    ret

; out_int(rdi = signed 64 bit integer) - appends the number in decimal.
out_int:
    cmp byte [rel out_quiet], 0
    jne .ret
    lea rsi, [rel num_buf + 31]
    mov byte [rsi], 0
    mov rax, rdi
    mov r8, rdi             ; remember the sign
    test rax, rax
    jns .digits
    neg rax                 ; INT64_MIN stays negative, handled as unsigned below
.digits:
    mov ecx, 10
.next:
    xor edx, edx
    div rcx                 ; unsigned division: works for INT64_MIN too
    add dl, '0'
    dec rsi
    mov [rsi], dl
    test rax, rax
    jnz .next
    test r8, r8
    jns .print
    dec rsi
    mov byte [rsi], '-'
.print:
    mov rdi, rsi
    jmp out_str
.ret:
    ret

; out_fixed1(xmm0 = double) - appends the number with one decimal, rounded
; half up like Java's "%.1f" (e.g. 3.25 -> "3.3").
out_fixed1:
    cmp byte [rel out_quiet], 0
    jne .ret
    push rbx
    xorpd xmm1, xmm1
    comisd xmm0, xmm1
    jae .positive
    xorpd xmm0, [rel sign_mask]
    sub rsp, 16
    movsd [rsp], xmm0
    mov edi, '-'
    call out_char
    movsd xmm0, [rsp]
    add rsp, 16
.positive:
    mulsd xmm0, [rel ten]
    call java_round         ; rax = round(x * 10)
    xor edx, edx
    mov ecx, 10
    div rcx
    mov rbx, rdx            ; tenths
    mov rdi, rax
    call out_int
    mov edi, '.'
    call out_char
    lea rdi, ['0' + rbx]
    call out_char
    pop rbx
.ret:
    ret

; err_flush() - flushes stdout so error text appears after normal output.
err_flush:
    jmp out_flush

; err_str(rdi = zero terminated string) - writes the string to stderr (fd 2),
; unbuffered. stdout is flushed first.
err_str:
    push rbx
    mov rbx, rdi
    call out_flush
    mov rdi, rbx
    xor edx, edx
.len:
    cmp byte [rdi + rdx], 0
    je .write
    inc rdx
    jmp .len
.write:
    test rdx, rdx
    jz .done
    mov eax, SYS_WRITE
    mov edi, 2
    mov rsi, rbx
    syscall
    cmp rax, -4
    je .write
    test rax, rax
    jle .done
    add rbx, rax
    sub rdx, rax
    jmp .write
.done:
    pop rbx
    ret

; err_int(rdi = signed integer) - writes the number to stderr.
err_int:
    push rbx
    push r12
    sub rsp, 8
    mov r12, rdi
    mov bl, [rel out_quiet]
    mov byte [rel out_quiet], 0
    call out_flush
    mov rdi, r12
    call out_int            ; format into the (empty) output buffer ...
    lea rdi, [rel out_buf]
    mov rax, [rel out_len]
    mov byte [rdi + rax], 0
    mov qword [rel out_len], 0
    lea rsi, [rel num_buf]  ; ... and move it to num_buf for err_str
    xor ecx, ecx
.copy:
    mov al, [rdi + rcx]
    mov [rsi + rcx], al
    inc rcx
    test al, al
    jnz .copy
    mov [rel out_quiet], bl
    lea rdi, [rel num_buf]
    call err_str
    add rsp, 8
    pop r12
    pop rbx
    ret

; parse_long(rdi = zero terminated string) -> rax = value, rdx = 1 if the
; text is a valid 64 bit number, else rdx = 0. Accepts an optional + or -
; and at least one digit, nothing else (like Java's Long.parseLong).
parse_long:
    xor eax, eax            ; accumulated magnitude
    xor r8d, r8d            ; 1 = negative
    movzx ecx, byte [rdi]
    cmp cl, '-'
    jne .plus
    mov r8d, 1
    inc rdi
    jmp .first
.plus:
    cmp cl, '+'
    jne .first
    inc rdi
.first:
    cmp byte [rdi], 0
    je .fail                ; no digit at all
    mov r9d, 10
.loop:
    movzx ecx, byte [rdi]
    test cl, cl
    jz .end
    sub ecx, '0'
    cmp ecx, 9
    ja .fail
    mul r9                  ; rdx:rax = rax * 10
    test rdx, rdx
    jnz .fail
    add rax, rcx
    jc .fail
    inc rdi
    jmp .loop
.end:
    mov rdx, 0x8000000000000000
    test r8d, r8d
    jz .positive
    cmp rax, rdx
    ja .fail
    neg rax
    mov edx, 1
    ret
.positive:
    cmp rax, rdx
    jae .fail
    mov edx, 1
    ret
.fail:
    xor eax, eax
    xor edx, edx
    ret

; trim(rdi = zero terminated string) -> rax = start of the string without
; leading and trailing bytes <= space (Java's String.trim); the string is
; cut in place after the last kept byte.
trim:
    mov rax, rdi
.lead:
    movzx ecx, byte [rax]
    test cl, cl
    jz .done
    cmp cl, ' '
    ja .found
    inc rax
    jmp .lead
.found:
    mov rdx, rax            ; rdx = one after the last byte > space
    mov rsi, rax
.scan:
    movzx ecx, byte [rsi]
    test cl, cl
    jz .cut
    inc rsi
    cmp cl, ' '
    jbe .scan
    mov rdx, rsi
    jmp .scan
.cut:
    mov byte [rdx], 0
.done:
    ret

; is_blank(rdi = zero terminated string) -> rax = 1 if it is empty or only
; contains bytes <= space.
is_blank:
    movzx ecx, byte [rdi]
    test cl, cl
    jz .yes
    inc rdi
    cmp cl, ' '
    jbe is_blank
    xor eax, eax
    ret
.yes:
    mov eax, 1
    ret

; in_fill() - reads the next block of stdin into in_buf.
; Returns rax = number of bytes (0 at end of input or on error).
in_fill:
    cmp qword [rel in_eof], 0
    jne .eof
.again:
    mov eax, SYS_READ
    xor edi, edi
    lea rsi, [rel in_buf]
    mov edx, IN_CAP
    syscall
    cmp rax, -4             ; EINTR
    je .again
    test rax, rax
    jle .eof
    mov [rel in_len], rax
    mov qword [rel in_pos], 0
    ret
.eof:
    mov qword [rel in_eof], 1
    mov qword [rel in_len], 0
    mov qword [rel in_pos], 0
    xor eax, eax
    ret

; read_line(rdi = buffer, rsi = capacity incl. the terminating zero)
; Reads one line from stdin without the line break. Longer lines are cut to
; the capacity (the rest of the line is skipped). The buffer is always zero
; terminated. Returns rax = length, or -1 at end of input when nothing was
; read (like Scanner.nextLine throwing NoSuchElementException in Java).
read_line:
    push rbx
    push r12
    push r13
    push r14
    sub rsp, 8
    mov rbx, rdi            ; buffer
    lea r12, [rsi - 1]      ; max characters
    xor r13d, r13d          ; length stored
    xor r14d, r14d          ; 1 = any byte consumed
    call out_flush          ; show the prompt before waiting
.next:
    mov rax, [rel in_pos]
    cmp rax, [rel in_len]
    jb .have
    call in_fill
    test rax, rax
    jz .end_of_input
    xor eax, eax
.have:
    lea rdx, [rel in_buf]
    movzx ecx, byte [rdx + rax]
    inc rax
    mov [rel in_pos], rax
    mov r14d, 1
    cmp cl, 10
    je .line_done
    cmp r13, r12
    jae .next               ; buffer full: skip the rest of the line
    mov [rbx + r13], cl
    inc r13
    jmp .next
.end_of_input:
    test r14, r14
    jnz .line_done
    mov byte [rbx], 0
    mov rax, -1
    jmp .ret
.line_done:
    mov byte [rbx + r13], 0
    mov rax, r13
.ret:
    add rsp, 8
    pop r14
    pop r13
    pop r12
    pop rbx
    ret

; sleep_ms(rdi = milliseconds) - flushes stdout and sleeps (nanosleep).
; An interrupted sleep continues with the remaining time.
sleep_ms:
    push rbx
    mov rbx, rdi
    call out_flush
    mov rax, rbx
    xor edx, edx
    mov ecx, 1000
    div rcx
    mov [rel ts_req], rax
    imul rdx, rdx, 1000000
    mov [rel ts_req + 8], rdx
.again:
    mov eax, SYS_NANOSLEEP
    lea rdi, [rel ts_req]
    lea rsi, [rel ts_rem]
    syscall
    cmp rax, -4
    jne .done
    mov rax, [rel ts_rem]
    mov [rel ts_req], rax
    mov rax, [rel ts_rem + 8]
    mov [rel ts_req + 8], rax
    jmp .again
.done:
    pop rbx
    ret

; sys_exit(rdi = exit code) - flushes stdout and ends the process.
sys_exit:
    push rdi
    call out_flush
    pop rdi
    mov eax, SYS_EXIT
    syscall

section .rodata
align 16
sign_mask: dq 0x8000000000000000, 0
ten:       dq 10.0
