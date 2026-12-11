#!/bin/sh
# Builds life-game without make: nasm + ld only.
# Usage: ./build.sh [extra nasm flags, e.g. -DREFERENCE_RNG]
set -e
cd "$(dirname "$0")"
mkdir -p build
for module in main io rng data game battle effects; do
  nasm -f elf64 -g -w+all -I src/ "$@" -o "build/$module.o" "src/$module.asm"
done
ld -o life-game build/main.o build/io.o build/rng.o build/data.o build/game.o build/battle.o build/effects.o
echo "built ./life-game"
