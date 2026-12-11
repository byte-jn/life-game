# life-game (Go)

A text-based hero story in the terminal with battles, weapons, enemies and
locations. It is an auto-battler: you watch what the hero does. Time based
battles with weapon wear and enchantments, level ups, weapon drops, events
and infos with effects, totems, respawns or permadeath, and the Demon King as
final boss.

The program is in [`go/`](go/), the game data (JSON) in
[`go/resources/data/`](go/resources/data/).

## Build and run

```bash
cd go
go build ./cmd/life-game
./life-game --difficulty 3 --seed 42
```

Go 1.22 or newer, standard library only. The binary is `go/life-game`
(`life-game.exe` on Windows).

## Options

`--seed N`, `--delay MS` (default 300), `--difficulty N` (1-5), `--name X`,
`--max-turns N`, `--data DIR`, `--help`.

Without `--data` the data folder is searched in `./resources/data`, then in
`resources/data` next to the binary, then in `./go/resources/data` (start
from the repository root). With `go generate ./internal/catalog` and
`go build -tags embedded ./cmd/life-game` the data is compiled into the
binary.

## Tests and simulation

```bash
cd go
go test ./...
go run ./cmd/simulate
```

`go run ./cmd/simulate` prints the win rates of 200 games per difficulty.
Rules, balance, the JSON data format (how to add mobs, weapons, events) and
details: [`go/README.md`](go/README.md).

## How this was made

The Go version was ported from the Java version of the game by Jannis Lauer.
The Go code was written entirely with AI (Claude by Anthropic): code, tests,
simulation, CI workflow and documentation. It was checked with automated tests
and the win rate simulation, not reviewed line by line by a person.

## License

MIT, see [`LICENSE`](LICENSE).
