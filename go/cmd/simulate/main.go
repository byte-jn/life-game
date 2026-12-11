// Command simulate plays 200 games per difficulty (seeds 1-200, at most 200
// turns, no delay) and prints the win rates, like java/test/Simulation.java.
//
// Usage: simulate [--data DIR] [FIRST_SEED]
package main

import (
	"fmt"
	"io"
	"os"
	"strconv"

	"life-game/internal/catalog"
	"life-game/internal/console"
	"life-game/internal/game"
)

const (
	runs     = 200
	maxTurns = 200
)

// stats are the outcome counts, total turns and total deaths of all runs.
type stats struct {
	outcomes map[game.Outcome]int
	turns    int
	deaths   int
}

func play(cat *catalog.Catalog, difficulty int, firstSeed int64) (stats, error) {
	result := stats{outcomes: map[game.Outcome]int{}}
	for seed := firstSeed; seed < firstSeed+runs; seed++ {
		options := game.Options{Seed: &seed, Difficulty: &difficulty, Name: "Sim", MaxTurns: maxTurns}
		g, err := game.New(cat, options, console.Empty(), io.Discard)
		if err != nil {
			return result, err
		}
		result.outcomes[g.Run()]++
		result.turns += g.Turn()
		result.deaths += g.Player().Deaths
	}
	return result, nil
}

func main() {
	dataDir := ""
	firstSeed := int64(1)
	args := os.Args[1:]
	for i := 0; i < len(args); i++ {
		if args[i] == "--data" && i+1 < len(args) {
			dataDir = args[i+1]
			i++
			continue
		}
		seed, err := strconv.ParseInt(args[i], 10, 64)
		if err != nil {
			fmt.Fprintln(os.Stderr, "Usage: simulate [--data DIR] [FIRST_SEED]")
			os.Exit(1)
		}
		firstSeed = seed
	}
	cat, err := catalog.LoadDefault(dataDir)
	if err != nil {
		fmt.Fprintln(os.Stderr, "Error:", err)
		os.Exit(1)
	}
	fmt.Println("| Difficulty | Wins | Defeats | Turn limit | Win rate | Avg turns | Avg deaths |")
	fmt.Println("|---|---|---|---|---|---|---|")
	for _, template := range cat.Players() {
		s, err := play(cat, template.DifficultyCode, firstSeed)
		if err != nil {
			fmt.Fprintln(os.Stderr, "Error:", err)
			os.Exit(1)
		}
		wins := s.outcomes[game.Victory]
		fmt.Printf("| %d %s | %d | %d | %d | %.1f %% | %.0f | %.1f |\n",
			template.DifficultyCode, template.DifficultySlogan, wins,
			s.outcomes[game.Defeat], s.outcomes[game.TurnLimit],
			float64(wins)*100/runs, float64(s.turns)/runs, float64(s.deaths)/runs)
	}
}
