package game

import (
	"fmt"
	"io"
	"strings"
	"testing"

	"life-game/internal/catalog"
	"life-game/internal/console"
	"life-game/internal/testutil"
)

// Integration tests with the shared data in java/resources/data.

func realCatalog(t *testing.T) *catalog.Catalog {
	t.Helper()
	cat, err := catalog.Load(testutil.DataDir(t))
	if err != nil {
		t.Fatal(err)
	}
	return cat
}

func TestGameWithFixedSeedRunsToTheEnd(t *testing.T) {
	cat := realCatalog(t)
	outcome, g, text := play(t, cat, options(42, code(3), 200))
	turns := g.Turn()
	if turns < 1 || turns > 200 || (outcome == TurnLimit && turns != 200) {
		t.Fatalf("outcome %v after %d turns", outcome, turns)
	}
	for _, want := range []string{
		"--- Turn 1 ---", "Result:       " + outcome.Text(), fmt.Sprintf("Turns:        %d", turns),
	} {
		if !strings.Contains(text, want) {
			t.Errorf("missing %q", want)
		}
	}
	if !strings.Contains(text, "[Turn 1] Lv 1 | HP ") && !strings.Contains(text, "died") {
		t.Error("status line of turn 1")
	}
	again, _, textAgain := play(t, cat, options(42, code(3), 200))
	if again != outcome || textAgain != text {
		t.Fatal("the same seed replays the same game")
	}
}

func TestTurnLimitStopsTheRealGame(t *testing.T) {
	outcome, g, text := play(t, realCatalog(t), options(5, code(1), 3))
	if outcome != TurnLimit || g.Turn() != 3 || !strings.Contains(text, "Result:       Turn limit reached - the journey ends here") {
		t.Fatalf("outcome %v turns %d", outcome, g.Turn())
	}
}

func TestEveryDifficultyFinishes(t *testing.T) {
	cat := realCatalog(t)
	for difficulty := 1; difficulty <= 5; difficulty++ {
		for seed := int64(1); seed <= 10; seed++ {
			outcome, g, _ := play(t, cat, options(seed, code(difficulty), 200))
			if g.Turn() > 200 || outcome == Running {
				t.Fatalf("difficulty %d seed %d: %v after %d turns", difficulty, seed, outcome, g.Turn())
			}
			if outcome == Defeat && g.Player().IsAlive() {
				t.Fatal("defeat means dead")
			}
		}
	}
}

func TestDifficultyFiveIsPermadeathWithFixedName(t *testing.T) {
	cat := realCatalog(t)
	for seed := int64(1); seed <= 20; seed++ {
		outcome, g, _ := play(t, cat, options(seed, code(5), 200))
		if g.Player().Deaths != 0 || g.Player().Name != "Real Man" {
			t.Fatalf("seed %d: deaths %d name %q", seed, g.Player().Deaths, g.Player().Name)
		}
		if outcome == Defeat && g.Player().Health != 0 {
			t.Fatal("dead for good")
		}
	}
}

// TestBalanceTargets plays 200 games per difficulty like
// java/test/Simulation.java and checks the same targets.
func TestBalanceTargets(t *testing.T) {
	if testing.Short() {
		t.Skip("simulation skipped in short mode")
	}
	cat := realCatalog(t)
	rate := func(difficulty int) float64 {
		wins := 0
		for seed := int64(1); seed <= 200; seed++ {
			opts := options(seed, code(difficulty), 200)
			opts.Name = "Sim"
			g, err := New(cat, opts, console.Empty(), io.Discard)
			if err != nil {
				t.Fatal(err)
			}
			if g.Run() == Victory {
				wins++
			}
		}
		return float64(wins) * 100 / 200
	}
	rates := []float64{rate(1), rate(2), rate(3), rate(4), rate(5)}
	table := fmt.Sprintf("win rates: 1=%.1f 2=%.1f 3=%.1f 4=%.1f 5=%.1f", rates[0], rates[1], rates[2], rates[3], rates[4])
	t.Log(table)
	if rates[0] < 95 || rates[1] < 90 || rates[2] < 55 || rates[2] >= 90 ||
		rates[3] < 5 || rates[3] > 35 || rates[4] > 5 {
		t.Fatal("balance targets missed: " + table)
	}
}
