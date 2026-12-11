#!/usr/bin/env bash
# Development check: builds the java.util.Random variant of the assembly game
# (make java-rng) and compares its output with the Java version for many
# seeds and all difficulties. Needs a JDK. Usage: tests/compare_java.sh [SEEDS]
set -euo pipefail
cd "$(dirname "$0")/.."
seeds=${1:-50}
java_dir=../java
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
make -s java-rng
javac -encoding UTF-8 -cp "$java_dir/lib/*" -d "$out/classes" $(find "$java_dir/src" -name '*.java')
fail=0
for difficulty in 1 2 3 4 5; do
  for seed in $(seq 1 "$seeds"); do
    args=(--seed "$seed" --difficulty "$difficulty" --name Test --delay 0 --max-turns 200)
    (cd "$java_dir" && java -cp "$out/classes:lib/*" Main "${args[@]}") > "$out/java.txt" 2>/dev/null
    ./life-game-javarng "${args[@]}" > "$out/asm.txt"
    if ! cmp -s "$out/java.txt" "$out/asm.txt"; then
      echo "difference: difficulty $difficulty seed $seed"
      diff "$out/java.txt" "$out/asm.txt" | head -5
      fail=1
    fi
  done
done
[ "$fail" = 0 ] && echo "identical output for $seeds seeds x 5 difficulties"
exit $fail
