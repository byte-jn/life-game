// Command life-game is a text based auto-battler: choose a difficulty and
// watch the hero.
package main

import (
	"bufio"
	"fmt"
	"io"
	"math"
	"os"
	"strconv"
	"strings"

	"life-game/internal/catalog"
	"life-game/internal/console"
	"life-game/internal/game"
)

const usage = `Usage: life-game [options]

life-game is an auto-battler: choose a difficulty and watch the hero.

Options:
  --seed N         random seed, the same seed replays the same game
  --delay MS       pause after each turn in milliseconds (default 300)
  --difficulty N   difficulty code 1-5, skips the question
  --name X         hero name, skips the question
  --max-turns N    end the game after N turns (default: no limit)
  --data DIR       data folder (default: ./resources/data, then
                   resources/data next to the binary, then
                   ./go/resources/data)
  --help           show this help
`

// cliOptions are the parsed command line options.
type cliOptions struct {
	game game.Options
	data string
	help bool
}

func main() {
	os.Exit(run(os.Args[1:], os.Stdin, os.Stdout, os.Stderr))
}

// run is the testable entry point; it returns the exit code.
func run(args []string, stdin io.Reader, stdout, stderr io.Writer) int {
	options, err := parse(args)
	if err != nil {
		fmt.Fprintln(stderr, "Error:", err)
		fmt.Fprintln(stderr, "Use --help for the list of options.")
		return 1
	}
	if options.help {
		fmt.Fprint(stdout, usage)
		return 0
	}
	cat, err := catalog.LoadDefault(options.data)
	if err != nil {
		fmt.Fprintln(stderr, "Error:", err)
		return 1
	}
	out := bufio.NewWriter(stdout)
	defer out.Flush()
	g, err := game.New(cat, options.game, console.New(stdin), out)
	if err != nil {
		out.Flush()
		fmt.Fprintln(stderr, "Error:", err)
		return 1
	}
	g.Run()
	g.PrintSummary()
	return 0
}

// valueOptions are the options that take a value.
var valueOptions = map[string]bool{
	"--seed": true, "--delay": true, "--difficulty": true,
	"--name": true, "--max-turns": true, "--data": true,
}

// parse reads the command line options. Unknown options, missing values and
// values out of range are errors.
func parse(args []string) (cliOptions, error) {
	options := cliOptions{game: game.DefaultOptions()}
	for i := 0; i < len(args); i++ {
		arg := args[i]
		if arg == "--help" || arg == "-h" {
			options.help = true
			return options, nil
		}
		if !valueOptions[arg] {
			return options, fmt.Errorf("Unknown option %s", arg)
		}
		i++
		if i >= len(args) || strings.HasPrefix(args[i], "--") {
			return options, fmt.Errorf("%s needs a value", arg)
		}
		value := args[i]
		switch arg {
		case "--seed":
			seed, err := parseLong(arg, value)
			if err != nil {
				return options, err
			}
			options.game.Seed = &seed
		case "--delay":
			delay, err := parseLong(arg, value)
			if err == nil {
				err = atLeast(arg, delay, 0)
			}
			if err != nil {
				return options, err
			}
			options.game.DelayMs = delay
		case "--difficulty":
			difficulty, err := parseInt(arg, value, 1)
			if err != nil {
				return options, err
			}
			options.game.Difficulty = &difficulty
		case "--name":
			options.game.Name = value
		case "--max-turns":
			maxTurns, err := parseInt(arg, value, 0)
			if err != nil {
				return options, err
			}
			options.game.MaxTurns = maxTurns
		case "--data":
			options.data = value
		}
	}
	return options, nil
}

func parseLong(option, value string) (int64, error) {
	number, err := strconv.ParseInt(value, 10, 64)
	if err != nil {
		return 0, fmt.Errorf("%s expects a number, got '%s'", option, value)
	}
	return number, nil
}

func parseInt(option, value string, min int64) (int, error) {
	number, err := parseLong(option, value)
	if err != nil {
		return 0, err
	}
	if err := atLeast(option, number, min); err != nil {
		return 0, err
	}
	if number > math.MaxInt32 {
		return 0, fmt.Errorf("%s is too large: %s", option, value)
	}
	return int(number), nil
}

func atLeast(option string, value, min int64) error {
	if value < min {
		return fmt.Errorf("%s must be at least %d", option, min)
	}
	return nil
}
