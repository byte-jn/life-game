#!/usr/bin/env bash
# Builds the assembly version and checks it: full games for every
# difficulty, option errors, prompts and end of input, determinism, the
# turn limit, the delay and the balance simulation.
# Usage (from anywhere): assembly/tests/run.sh
set -uo pipefail
cd "$(dirname "$0")/.."

failures=0
checks=0
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

pass() { checks=$((checks + 1)); }
fail() { checks=$((checks + 1)); failures=$((failures + 1)); echo "FAIL: $*"; }

# expect_contains FILE TEXT DESCRIPTION
expect_contains() {
  if grep -qF -- "$2" "$1"; then pass; else fail "$3: missing '$2'"; fi
}

# run_game NAME EXPECTED_EXIT INPUT ARGS... -> $tmp/NAME.out, $tmp/NAME.err
run_game() {
  local name=$1 expected=$2 input=$3
  shift 3
  printf '%b' "$input" | ./life-game "$@" > "$tmp/$name.out" 2> "$tmp/$name.err"
  local code=$?
  if [ "$code" -eq "$expected" ]; then pass; else fail "$name: exit code $code, expected $expected ($*)"; fi
}

echo "== build"
if command -v make > /dev/null; then
  make -s all reference-rng || { echo "FAIL: build"; exit 1; }
else
  ./build.sh > /dev/null || { echo "FAIL: build"; exit 1; }
  ./build.sh -DREFERENCE_RNG > /dev/null && mv life-game life-game-refrng && ./build.sh > /dev/null
fi

echo "== full games, every difficulty"
for difficulty in 1 2 3 4 5; do
  for seed in 1 7 42 1234; do
    name="game_${difficulty}_${seed}"
    run_game "$name" 0 "" --seed "$seed" --difficulty "$difficulty" --name Tester --delay 0 --max-turns 200
    out="$tmp/$name.out"
    expect_contains "$out" 'Tester sets out on difficulty "' "$name"
    expect_contains "$out" "--- Turn 1 ---" "$name"
    expect_contains "$out" "[Turn 1] Lv 1 | HP " "$name"
    expect_contains "$out" " hits with " "$name"
    expect_contains "$out" " of battle." "$name"
    expect_contains "$out" "Result:       " "$name"
    expect_contains "$out" "Difficulty:   " "$name"
    expect_contains "$out" "Infos:        " "$name"
    expect_contains "$out" "============================================" "$name"
    if [ -s "$tmp/$name.err" ]; then fail "$name: unexpected stderr output"; else pass; fi
    if grep -Eq "Result: +(Victory|Defeat|Turn limit)" "$out"; then pass; else fail "$name: no result"; fi
  done
done

echo "== victory, boss and level up texts"
cat "$tmp"/game_1_*.out > "$tmp/all1.out"
expect_contains "$tmp/all1.out" "The sky turns black. The Demon King blocks the way!" "boss"
expect_contains "$tmp/all1.out" "Victory - the final boss is defeated" "victory"
expect_contains "$tmp/all1.out" "Level up! Tester is now level 2" "level up"
cat "$tmp"/game_5_*.out > "$tmp/all5.out"
expect_contains "$tmp/all5.out" "Defeat - the hero is dead for good" "permadeath"
expect_contains "$tmp/all5.out" "There is no coming back." "permadeath"

echo "== determinism"
run_game same1 0 "" --seed 99 --difficulty 3 --name Same --delay 0 --max-turns 200
run_game same2 0 "" --seed 99 --difficulty 3 --name Same --delay 0 --max-turns 200
if cmp -s "$tmp/same1.out" "$tmp/same2.out"; then pass; else fail "same seed gives different output"; fi
run_game other 0 "" --seed 100 --difficulty 3 --name Same --delay 0 --max-turns 200
if cmp -s "$tmp/same1.out" "$tmp/other.out"; then fail "different seeds give the same output"; else pass; fi

echo "== turn limit"
run_game limit 0 "" --seed 5 --difficulty 1 --name Short --delay 0 --max-turns 3
expect_contains "$tmp/limit.out" "Turn limit reached - the journey ends here" "turn limit"
expect_contains "$tmp/limit.out" "Turns:        3" "turn limit"
if grep -qF -- "--- Turn 4 ---" "$tmp/limit.out"; then fail "turn limit: played turn 4"; else pass; fi

echo "== options"
run_game help 0 "" --help
expect_contains "$tmp/help.out" "Usage: life-game [options]" "--help"
expect_contains "$tmp/help.out" "--max-turns N" "--help"
run_game help_short 0 "" -h
expect_contains "$tmp/help_short.out" "Usage:" "-h"

check_error() { # NAME MESSAGE ARGS...
  local name=$1 message=$2
  shift 2
  run_game "$name" 1 "" "$@"
  expect_contains "$tmp/$name.err" "Error: $message" "$name"
  if [ -s "$tmp/$name.out" ]; then fail "$name: unexpected stdout output"; else pass; fi
}
check_error bad_difficulty "--difficulty must be at least 1" --difficulty 0
check_error unknown_difficulty "Unknown difficulty 9" --difficulty 9
check_error nan_difficulty "--difficulty expects a number, got 'abc'" --difficulty abc
check_error large_difficulty "--difficulty is too large: 3000000000" --difficulty 3000000000
check_error unknown_option "Unknown option --fast" --fast
check_error missing_value "--name needs a value" --name
check_error option_as_value "--seed needs a value" --seed --delay 0
check_error bad_seed "--seed expects a number, got '12x'" --seed 12x
check_error negative_delay "--delay must be at least 0" --delay -5
check_error negative_turns "--max-turns must be at least 0" --max-turns -1
expect_contains "$tmp/unknown_option.err" "Use --help for the list of options." "unknown option"

echo "== prompts and end of input"
run_game eof 0 "" --seed 1 --delay 0 --max-turns 2
expect_contains "$tmp/eof.out" "Choose one of the difficulties:" "eof"
expect_contains "$tmp/eof.out" " 5 - Mein Leben (permadeath)" "eof"
expect_contains "$tmp/eof.out" "No input, using difficulty 3" "eof"
expect_contains "$tmp/eof.out" "How would you like to be known under:" "eof"
expect_contains "$tmp/eof.out" 'Hero sets out on difficulty "Do or die".' "eof"
run_game typed 0 "abc\n8\n2\n  Bob  \n" --seed 1 --delay 0 --max-turns 2
expect_contains "$tmp/typed.out" "Please enter a number:" "typed"
expect_contains "$tmp/typed.out" "Unknown difficulty, try again" "typed"
expect_contains "$tmp/typed.out" 'Bob sets out on difficulty "Don'"'"'t hurt me".' "typed"
run_game fixed_name 0 "4\n" --seed 1 --delay 0 --max-turns 2
expect_contains "$tmp/fixed_name.out" 'Terror sets out on difficulty "Call me Terror".' "difficulty name"
run_game option_name 0 "" --seed 1 --delay 0 --max-turns 2 --difficulty 5 --name "Ada Lovelace"
expect_contains "$tmp/option_name.out" 'Ada Lovelace sets out on difficulty "Mein Leben".' "--name"

echo "== delay"
start=$(date +%s%N)
run_game delay 0 "" --seed 1 --difficulty 1 --name D --delay 100 --max-turns 3
elapsed=$(( ($(date +%s%N) - start) / 1000000 ))
if [ "$elapsed" -ge 280 ]; then pass; else fail "delay: 3 turns with --delay 100 took only ${elapsed} ms"; fi

echo "== simulation"
./life-game --simulate > "$tmp/sim.txt"
cat "$tmp/sim.txt"
# reference win rates for seeds 1-200 (README.md, "Difficulties and balance")
ref_rates=(100.0 98.0 62.0 13.5 2.0)
for difficulty in 1 2 3 4 5; do
  rate=$(awk -F'|' -v d="$difficulty" '$2 ~ "^ "d" " { gsub(/[ %]/, "", $6); print $6 }' "$tmp/sim.txt")
  if [ -z "$rate" ]; then fail "simulation: no row for difficulty $difficulty"; continue; fi
  ref=${ref_rates[$((difficulty - 1))]}
  if awk -v a="$rate" -v r="$ref" 'BEGIN { d = a - r; if (d < 0) d = -d; exit !(d <= 10) }'; then
    pass
  else
    fail "simulation: difficulty $difficulty win rate $rate % differs more than 10 points from the reference ($ref %)"
  fi
done
# With the 48 bit LCG reference generator the simulation must give exactly
# the stored wins per difficulty (seeds 1-200 with the current data). After
# an intended change of the rules or the data, update the reference values.
./life-game-refrng --simulate > "$tmp/sim_ref.txt"
cat "$tmp/sim_ref.txt"
wins=$(awk -F'|' 'NR > 2 { gsub(/ /, "", $3); printf "%s ", $3 }' "$tmp/sim_ref.txt")
if [ "$wins" = "200 196 124 27 4 " ]; then pass; else fail "reference-rng simulation: wins '$wins', expected '200 196 124 27 4'"; fi

echo
if [ "$failures" -eq 0 ]; then
  echo "All $checks checks passed."
else
  echo "$failures of $checks checks failed."
  exit 1
fi
