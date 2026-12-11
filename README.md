# life-game (Go)

A text-based hero story in the terminal with battles, weapons, enemies and
locations. It is an auto-battler: you watch what the hero does.

This branch holds the Go port in [`go/`](go/) and the Java version it was
ported from in [`java/`](java/). Both use the same rules, constants, command
line options and game data in [`java/resources/data/`](java/resources/data/).

## Go version

```bash
cd go
go build ./cmd/life-game
./life-game --difficulty 3 --seed 42
```

Go 1.22 or newer, standard library only. The binary is `go/life-game`
(`life-game.exe` on Windows). Options: `--seed N`, `--delay MS` (default
300), `--difficulty N` (1-5), `--name X`, `--max-turns N`, `--data DIR`,
`--help`. Without `--data` the data folder is searched in `./resources/data`,
`../java/resources/data` and next to the binary; with `go generate
./internal/catalog` and `go build -tags embedded ./cmd/life-game` the data is
compiled into the binary. Tests: `go test ./...`; win rates: `go run
./cmd/simulate`. Details: [`go/README.md`](go/README.md).

## Java version

The Java version is the reference: time based battles with weapon wear and
enchantments, level ups, weapon drops, events and infos with effects, totems,
respawns or permadeath, and the Demon King as final boss.

```bash
cd java
javac -cp "lib/*" -d out $(find src -name '*.java')
java -cp "out:lib/*" Main
```

Options: `--seed N`, `--delay MS` (default 300), `--difficulty N` (1-5),
`--name X`, `--max-turns N`, `--help`. Details: [`java/README.md`](java/README.md).

The Rust port of the Java version is on the branch `release/rust`.

## License

MIT, see [`LICENSE`](LICENSE).
