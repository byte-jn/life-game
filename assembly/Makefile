# Builds the assembly version of life-game (x86-64 Linux, no libc).
# Needs only nasm and ld. The game data lives in src/data.asm and
# src/data.inc and is edited by hand (see README.md, "Game data").

NASM    ?= nasm
LD      ?= ld
NFLAGS  ?= -f elf64 -g -w+all -I src/
LDFLAGS ?=

MODULES := main io rng data game battle effects
SOURCES := $(MODULES:%=src/%.asm)
HEADERS := src/common.inc src/data.inc
OBJECTS := $(MODULES:%=build/%.o)
REF_OBJECTS := $(MODULES:%=build/refrng/%.o)

.PHONY: all test simulate reference-rng clean

all: life-game

life-game: $(OBJECTS)
	$(LD) $(LDFLAGS) -o $@ $(OBJECTS)

build/%.o: src/%.asm $(HEADERS)
	@mkdir -p build
	$(NASM) $(NFLAGS) -o $@ $<

# Variant with a 48 bit linear congruential reference generator instead of
# splitmix64 (-DREFERENCE_RNG). tests/run.sh checks that its simulation
# reproduces the stored win table exactly.
reference-rng: life-game-refrng

life-game-refrng: $(REF_OBJECTS)
	$(LD) $(LDFLAGS) -o $@ $(REF_OBJECTS)

build/refrng/%.o: src/%.asm $(HEADERS)
	@mkdir -p build/refrng
	$(NASM) $(NFLAGS) -DREFERENCE_RNG -o $@ $<

test: life-game
	./tests/run.sh

simulate: life-game
	./life-game --simulate

clean:
	rm -rf build life-game life-game-refrng
