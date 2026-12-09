#!/usr/bin/env bash
# Compiles the game and the tests and runs all JUnit tests.
# Run from the java/ folder: ./test.sh
set -euo pipefail
cd "$(dirname "$0")"

# Git Bash on Windows needs ";" as classpath separator
case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) sep=";" ;; *) sep=":" ;; esac

rm -rf out out-test
javac --release 17 -encoding UTF-8 -cp "lib/*" -d out $(find src -name '*.java')
javac --release 17 -encoding UTF-8 -d out-test -cp "out${sep}lib/*${sep}lib-test/*" $(find test -name '*.java')

classpath="out${sep}out-test"
for jar in lib/*.jar; do
  classpath="$classpath${sep}$jar"
done

java -jar lib-test/junit-platform-console-standalone-1.10.2.jar execute \
  --class-path "$classpath" --scan-class-path --include-classname '^(.*Test|Simulation)$' --disable-banner --details=tree "$@"
