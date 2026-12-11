# Builds the assembly version of life-game (x86-64 Linux, no libc).
# Needs only nasm and ld. The game data (src/data.asm, src/data.inc) is
# generated from ../java/resources/data with `make data` (needs python3).

NASM    ?= nasm
LD      ?= ld
NFLAGS  ?= -f elf64 -g -w+all -I src/
LDFLAGS ?=

MODULES := main io rng data game battle effects
SOURCES := $(MODULES:%=src/%.asm)
HEADERS := src/common.inc src/data.inc
OBJECTS := $(MODULES:%=build/%.o)
JAVA_OBJECTS := $(MODULES:%=build/java/%.o)

.PHONY: all test simulate java-rng data clean

all: life-game

life-game: $(OBJECTS)
	$(LD) $(LDFLAGS) -o $@ $(OBJECTS)

build/%.o: src/%.asm $(HEADERS)
	@mkdir -p build
	$(NASM) $(NFLAGS) -o $@ $<

# Variant with the random number generator of java.util.Random, used to
# compare the output with the Java version line by line (tests/compare_java.sh).
java-rng: life-game-javarng

life-game-javarng: $(JAVA_OBJECTS)
	$(LD) $(LDFLAGS) -o $@ $(JAVA_OBJECTS)

build/java/%.o: src/%.asm $(HEADERS)
	@mkdir -p build/java
	$(NASM) $(NFLAGS) -DJAVA_RNG -o $@ $<

test: life-game
	./tests/run.sh

simulate: life-game
	./life-game --simulate

data:
	python3 tools/gen_data.py

clean:
	rm -rf build life-game life-game-javarng
