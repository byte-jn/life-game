package game

import (
	"bytes"
	"errors"
	"strings"
	"testing"

	"life-game/internal/catalog"
	"life-game/internal/console"
)

func smallCatalog(t *testing.T) *catalog.Catalog {
	t.Helper()
	data := &catalog.Data{}
	files := [][2]string{
		{"weapons", `{"name": "Hand", "durability": -1, "damage": 2, "coolDown": 0.8, "lootable": false}`},
		{"weapons", `{"name": "Sword", "durability": 100, "damage": 10, "coolDown": 1.2}`},
		{"mobs", `{"name": "chicken", "health": 30, "weapon": ["Sword"]}`},
		{"mobs", `{"name": "Demon King", "health": 60, "boss": true}`},
		{"events", `{"name": "spring", "description": "Water.", "effect": {"name": "heal", "value": 10}}`},
		{"locations", `{"name": "village", "description": "Houses.", "possibleEvents": ["spring"]}`},
		{"initialPlayer", `{"difficultySlogan": "Easy", "difficulty": "easy", "difficultyCode": 1, "name": "Baby", "health": 500, "regenerationRate": 5, "weapon": ["Sword"]}`},
		{"initialPlayer", `{"difficultySlogan": "Hard", "difficulty": "hard", "difficultyCode": 3, "health": 50, "weapon": ["Sword"], "noRespawn": true, "enemyDamageMultiplier": 50}`},
	}
	for _, f := range files {
		if err := data.AddFile(f[0], f[0], []byte(f[1])); err != nil {
			t.Fatal(err)
		}
	}
	cat, err := catalog.New(data)
	if err != nil {
		t.Fatal(err)
	}
	return cat
}

func options(seed int64, difficulty *int, maxTurns int) Options {
	return Options{Seed: &seed, Difficulty: difficulty, MaxTurns: maxTurns}
}

func code(c int) *int { return &c }

func play(t *testing.T, cat *catalog.Catalog, opts Options) (Outcome, *Game, string) {
	t.Helper()
	var out bytes.Buffer
	g, err := New(cat, opts, console.Empty(), &out)
	if err != nil {
		t.Fatal(err)
	}
	outcome := g.Run()
	g.PrintSummary()
	return outcome, g, out.String()
}

func TestEasyGameIsWonAndReproducible(t *testing.T) {
	cat := smallCatalog(t)
	outcome, _, text := play(t, cat, options(9, code(1), 300))
	if outcome != Victory {
		t.Fatalf("outcome %v\n%s", outcome, text)
	}
	for _, want := range []string{
		"The sky turns black. The Demon King blocks the way!",
		"The Demon King falls. The land is free, and songs about Baby will be sung for ages.",
		"Result:       Victory - the final boss is defeated",
	} {
		if !strings.Contains(text, want) {
			t.Errorf("missing %q", want)
		}
	}
	if !strings.HasPrefix(text, "Baby sets out on difficulty \"Easy\".\n\n--- Turn 1 ---\nBaby arrives at the village. Houses.\n") {
		t.Fatalf("start:\n%s", text[:200])
	}
	if _, _, again := play(t, cat, options(9, code(1), 300)); again != text {
		t.Fatal("the same seed replays the same game")
	}
}

func TestDifferentSeedsGiveDifferentGames(t *testing.T) {
	cat := smallCatalog(t)
	_, _, first := play(t, cat, options(1, code(1), 50))
	_, _, second := play(t, cat, options(2, code(1), 50))
	if first == second {
		t.Fatal("different seeds, different games")
	}
}

func TestPermadeathEndsWithDefeat(t *testing.T) {
	outcome, g, text := play(t, smallCatalog(t), options(1, code(3), 300))
	if outcome != Defeat || g.Player().IsAlive() || g.Player().Deaths != 0 || g.Player().Name != "Hero" {
		t.Fatalf("outcome %v", outcome)
	}
	if !strings.Contains(text, "Hero died. There is no coming back. The darkness wins.") ||
		!strings.Contains(text, "Result:       Defeat - the hero is dead for good") {
		t.Fatal(text)
	}
}

func TestTurnLimitEndsTheGame(t *testing.T) {
	outcome, g, text := play(t, smallCatalog(t), options(1, code(1), 2))
	if outcome != TurnLimit || g.Turn() != 2 || !strings.HasPrefix(g.StatusLine(), "[Turn 2] Lv ") {
		t.Fatalf("outcome %v turn %d", outcome, g.Turn())
	}
	if g.Location().Name != "village" || !strings.Contains(text, "Result:       Turn limit reached - the journey ends here") {
		t.Fatal(text)
	}
}

func TestDifficultyAndNameAreAsked(t *testing.T) {
	var out bytes.Buffer
	g, err := New(smallCatalog(t), options(1, nil, 1), console.New(strings.NewReader("x\n7\n3\n  Zed \n")), &out)
	if err != nil {
		t.Fatal(err)
	}
	if g.Player().DifficultyCode != 3 || g.Player().Name != "Zed" {
		t.Fatalf("player %d %q", g.Player().DifficultyCode, g.Player().Name)
	}
	text := out.String()
	if !strings.HasPrefix(text, "Choose one of the difficulties:\n 1 - Easy (easy)\n 3 - Hard (hard)\n\nPlease enter a number:\n") {
		t.Fatalf("%q", text)
	}
	if !strings.Contains(text, "Unknown difficulty, try again") || !strings.Contains(text, "How would you like to be known under: \n") {
		t.Fatal(text)
	}
}

func TestDifficultyNameIsUsed(t *testing.T) {
	var out bytes.Buffer
	g, err := New(smallCatalog(t), options(1, nil, 1), console.New(strings.NewReader("1\n")), &out)
	if err != nil {
		t.Fatal(err)
	}
	if g.Player().Name != "Baby" || strings.Contains(out.String(), "known under") {
		t.Fatal("the name of the difficulty is used without asking")
	}
}

func TestEndOfInputUsesDefaultsAndNeverLoops(t *testing.T) {
	for _, input := range []string{"", "abc\nxyz", "7\n"} {
		var out bytes.Buffer
		g, err := New(smallCatalog(t), options(1, nil, 1), console.New(strings.NewReader(input)), &out)
		if err != nil {
			t.Fatal(err)
		}
		if g.Player().DifficultyCode != 3 || g.Player().Name != "Hero" ||
			!strings.Contains(out.String(), "No input, using difficulty 3") {
			t.Fatalf("input %q: %d %q", input, g.Player().DifficultyCode, g.Player().Name)
		}
	}
}

func TestNameOptionWins(t *testing.T) {
	opts := options(1, code(1), 1)
	opts.Name = "Sim"
	_, g, _ := play(t, smallCatalog(t), opts)
	if g.Player().Name != "Sim" {
		t.Fatal(g.Player().Name)
	}
	opts.Name = "   "
	_, g, _ = play(t, smallCatalog(t), opts)
	if g.Player().Name != "Baby" {
		t.Fatal("a blank --name is ignored")
	}
}

func TestUnknownDifficultyIsAnError(t *testing.T) {
	_, err := New(smallCatalog(t), options(1, code(9), 1), console.Empty(), &bytes.Buffer{})
	var unknown *UnknownDifficultyError
	if !errors.As(err, &unknown) || unknown.Code != 9 || err.Error() != "Unknown difficulty 9" {
		t.Fatalf("got %v", err)
	}
}

func TestSummaryHasAllFields(t *testing.T) {
	_, g, _ := play(t, smallCatalog(t), options(4, code(1), 3))
	lines := strings.Split(g.Summary(), "\n")
	want := []string{"====", "Result:", "Name:", "Difficulty:   Easy (easy)", "Turns:        3", "Level:", "Kills:",
		"Deaths:", "Loot:         0", "HP:", "Weapon:       Sword", "Weapons:", "Enchantments: -", "Items:        -",
		"Infos:        -", "===="}
	if len(lines) != len(want) {
		t.Fatalf("summary:\n%s", g.Summary())
	}
	for i, prefix := range want {
		if !strings.HasPrefix(lines[i], prefix) {
			t.Errorf("line %d %q, want prefix %q", i, lines[i], prefix)
		}
	}
	if len(lines[0]) != 44 {
		t.Fatal("44 = characters")
	}
}

func TestOutcomeTexts(t *testing.T) {
	if Running.Text() != "-" || Victory.String() != Victory.Text() {
		t.Fatal("texts")
	}
}

func TestNewRandIsDeterministic(t *testing.T) {
	seed := int64(-5)
	a, b := NewRand(&seed), NewRand(&seed)
	for range 10 {
		if a.Uint64() != b.Uint64() {
			t.Fatal("same seed, same numbers")
		}
	}
	if NewRand(nil) == nil {
		t.Fatal("random seed")
	}
}
