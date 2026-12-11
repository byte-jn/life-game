// Package game runs one game: the turn loop. All random numbers come from
// one seeded generator.
package game

import (
	"fmt"
	"io"
	"math"
	"math/rand/v2"
	"strings"
	"time"

	"life-game/internal/battle"
	"life-game/internal/catalog"
	"life-game/internal/console"
	"life-game/internal/effects"
	"life-game/internal/model"
	"life-game/internal/rules"
)

// Options are the settings of one game.
type Options struct {
	// Seed is the random seed, nil for a random game.
	Seed *int64
	// DelayMs is the pause after each turn in milliseconds.
	DelayMs int64
	// Difficulty is the difficulty code, nil to ask.
	Difficulty *int
	// Name is the hero name, empty to use the difficulty's name or ask.
	Name string
	// MaxTurns is the turn limit, 0 for no limit.
	MaxTurns int
}

// DefaultOptions returns the options without any command line argument.
func DefaultOptions() Options {
	return Options{DelayMs: rules.DefaultDelayMs}
}

// Outcome tells how a game ended.
type Outcome int

const (
	// Running: the game is not over yet.
	Running Outcome = iota
	// Victory: the final boss is defeated.
	Victory
	// Defeat: the hero is dead for good.
	Defeat
	// TurnLimit: the turn limit is reached.
	TurnLimit
)

// Text returns the text for the summary.
func (o Outcome) Text() string {
	switch o {
	case Victory:
		return "Victory - the final boss is defeated"
	case Defeat:
		return "Defeat - the hero is dead for good"
	case TurnLimit:
		return "Turn limit reached - the journey ends here"
	}
	return "-"
}

func (o Outcome) String() string { return o.Text() }

// NewRand returns the random number generator for a seed (PCG), or a
// randomly seeded one for nil.
func NewRand(seed *int64) *rand.Rand {
	if seed == nil {
		return rand.New(rand.NewPCG(rand.Uint64(), rand.Uint64()))
	}
	// the bits of the signed seed, so negative seeds work too
	return rand.New(rand.NewPCG(uint64(*seed), 0))
}

// UnknownDifficultyError is returned for a --difficulty that does not exist.
type UnknownDifficultyError struct{ Code int }

func (e *UnknownDifficultyError) Error() string {
	return fmt.Sprintf("Unknown difficulty %d", e.Code)
}

// Game is the state of one game.
type Game struct {
	catalog  *catalog.Catalog
	options  Options
	console  *console.Console
	out      io.Writer
	rng      *rand.Rand
	player   *model.Player
	location *model.Location
	turn     int
	outcome  Outcome
	// bossKillsNeeded grows after a lost boss fight.
	bossKillsNeeded int
}

// New creates the game: it chooses the difficulty and the hero name (from
// the options or asked on the console).
func New(cat *catalog.Catalog, options Options, con *console.Console, out io.Writer) (*Game, error) {
	g := &Game{
		catalog:         cat,
		options:         options,
		console:         con,
		out:             out,
		rng:             NewRand(options.Seed),
		bossKillsNeeded: rules.BossAfterKills,
	}
	if err := g.chooseDifficulty(); err != nil {
		return nil, err
	}
	g.configureName()
	return g, nil
}

// chooseDifficulty uses --difficulty, else asks until a known difficulty is
// chosen.
func (g *Game) chooseDifficulty() error {
	if g.options.Difficulty != nil {
		code := *g.options.Difficulty
		g.player = g.catalog.NewPlayer(code)
		if g.player == nil {
			return &UnknownDifficultyError{Code: code}
		}
		return nil
	}
	var message strings.Builder
	message.WriteString("Choose one of the difficulties:\n")
	for _, template := range g.catalog.Players() {
		fmt.Fprintf(&message, " %d - %s (%s)\n",
			template.DifficultyCode, template.DifficultySlogan, template.Difficulty)
	}
	for {
		code, ok := g.console.ReadInt(message.String(), g.out)
		if !ok {
			code = rules.DefaultDifficulty
			fmt.Fprintf(g.out, "No input, using difficulty %d\n", code)
			// the catalog validation makes sure the default difficulty exists
			g.player = g.catalog.NewPlayer(code)
			if g.player == nil {
				return &UnknownDifficultyError{Code: code}
			}
			return nil
		}
		if g.player = g.catalog.NewPlayer(code); g.player != nil {
			return nil
		}
		fmt.Fprintln(g.out, "Unknown difficulty, try again")
	}
}

// configureName uses --name, else the difficulty's name, else asks.
func (g *Game) configureName() {
	if strings.TrimSpace(g.options.Name) != "" {
		g.player.Name = g.options.Name
		return
	}
	if g.player.Name != "" {
		return
	}
	name, ok := g.console.ReadLine("How would you like to be known under: ", g.out)
	if !ok || name == "" {
		name = rules.DefaultName
	}
	g.player.Name = name
}

// Run plays until the game ends.
func (g *Game) Run() Outcome {
	fmt.Fprintf(g.out, "%s sets out on difficulty \"%s\".\n", g.player.Name, g.player.DifficultySlogan)
	for g.outcome == Running {
		if g.options.MaxTurns > 0 && g.turn >= g.options.MaxTurns {
			g.outcome = TurnLimit
			break
		}
		g.PlayTurn()
		console.Flush(g.out)
		g.pause()
	}
	console.Flush(g.out)
	return g.outcome
}

// PlayTurn plays one turn: wander, event, encounter, regeneration.
func (g *Game) PlayTurn() {
	g.turn++
	fmt.Fprintln(g.out)
	fmt.Fprintf(g.out, "--- Turn %d ---\n", g.turn)
	g.wanderAround()
	if !g.checkDeath() {
		return
	}
	if g.rng.Float64() < rules.EncounterChance {
		g.encounter()
		if g.outcome != Running || !g.checkDeath() {
			return
		}
	}
	g.player.Heal(effects.Regeneration(g.player, g.location.Name))
	fmt.Fprintln(g.out, g.StatusLine())
}

func (g *Game) wanderAround() {
	locations := g.catalog.Locations()
	g.location = locations[g.rng.IntN(len(locations))]
	fmt.Fprintf(g.out, "%s arrives at the %s. %s\n", g.player.Name, g.location.Name, g.location.Description)
	events := g.location.PossibleEvents
	if len(events) == 0 || g.rng.Float64() >= rules.EventChance {
		fmt.Fprintln(g.out, "Nothing happens here.")
		return
	}
	// validated by the catalog: every possible event exists and has a known effect
	event := g.catalog.Event(events[g.rng.IntN(len(events))])
	fmt.Fprintln(g.out, event.Description)
	_ = effects.Apply(*event.Effect, g.player, g.catalog, g.rng, g.out)
}

func (g *Game) encounter() {
	var template *model.Mob
	if g.player.Kills >= g.bossKillsNeeded {
		template = g.catalog.Boss()
		fmt.Fprintf(g.out, "The sky turns black. The %s blocks the way!\n", template.Name)
	} else {
		mobs := g.catalog.RegularMobs()
		template = mobs[g.rng.IntN(len(mobs))]
	}
	mob := template.Spawn(g.player.Level)
	result := battle.Fight(g.player, mob, g.catalog, g.rng, g.out)
	if result.Outcome != battle.Won {
		if mob.Boss {
			g.bossKillsNeeded = g.player.Kills + rules.KillsPerLevel
			fmt.Fprintf(g.out, "The %s laughs and vanishes. He will return when %s has grown stronger.\n",
				mob.Name, g.player.Name)
		}
		return
	}
	if mob.Boss {
		g.player.AddKill()
		g.outcome = Victory
		fmt.Fprintf(g.out, "The %s falls. The land is free, and songs about %s will be sung for ages.\n",
			mob.Name, g.player.Name)
		return
	}
	g.dropLoot(template)
	if g.player.AddKill() {
		fmt.Fprintf(g.out, "Level up! %s is now level %d (max HP %d).\n",
			g.player.Name, g.player.Level, g.player.MaxHealth)
	}
}

// dropLoot lets the mob leave its weapon (a fresh copy) with DropChance.
func (g *Game) dropLoot(template *model.Mob) {
	names := template.WeaponNames
	if len(names) == 0 || g.rng.Float64() >= rules.DropChance {
		return
	}
	name := names[g.rng.IntN(len(names))]
	if name == rules.FallbackWeapon {
		return
	}
	if weapon := g.catalog.Weapon(name); weapon != nil {
		g.player.AddWeapon(weapon)
		fmt.Fprintf(g.out, "%s dropped %s. %s now wields %s.\n",
			template.Name, name, g.player.Name, g.player.Primary.Name)
	}
}

// checkDeath returns false if the game is over.
func (g *Game) checkDeath() bool {
	name := g.player.Name
	switch g.player.CheckDeath() {
	case model.Totem:
		fmt.Fprintf(g.out, "The Totem Of Undying shatters. %s rises with full health!\n", name)
	case model.Respawn:
		left := "."
		if g.player.RespawnsLeft() >= 0 {
			left = fmt.Sprintf(" (%d respawns left).", g.player.RespawnsLeft())
		}
		fmt.Fprintf(g.out, "%s died and respawns with half health%s\n", name, left)
	case model.Dead:
		g.outcome = Defeat
		fmt.Fprintf(g.out, "%s died. There is no coming back. The darkness wins.\n", name)
	}
	return g.player.IsAlive()
}

// StatusLine is printed after each turn.
func (g *Game) StatusLine() string {
	p := g.player
	return fmt.Sprintf("[Turn %d] Lv %d | HP %d/%d | %s | Kills %d | Deaths %d | Loot %d",
		g.turn, p.Level, p.Health, p.MaxHealth, p.Primary, p.Kills, p.Deaths, p.LootCount())
}

// Summary is the full report at the end of the game.
func (g *Game) Summary() string {
	p := g.player
	line := strings.Repeat("=", 44)
	return strings.Join([]string{
		line,
		"Result:       " + g.outcome.Text(),
		"Name:         " + p.Name,
		"Difficulty:   " + p.DifficultySlogan + " (" + p.Difficulty + ")",
		fmt.Sprintf("Turns:        %d", g.turn),
		fmt.Sprintf("Level:        %d", p.Level),
		fmt.Sprintf("Kills:        %d", p.Kills),
		fmt.Sprintf("Deaths:       %d", p.Deaths),
		fmt.Sprintf("Loot:         %d", p.LootCount()),
		fmt.Sprintf("HP:           %d/%d", p.Health, p.MaxHealth),
		"Weapon:       " + p.Primary.String(),
		"Weapons:      " + model.ListOrNone(p.Weapons),
		"Enchantments: " + model.ListOrNone(p.Enchantments),
		"Items:        " + model.ListOrNone(p.Items),
		"Infos:        " + model.ListOrNone(p.Infos),
		line,
	}, "\n")
}

// PrintSummary prints an empty line and the summary.
func (g *Game) PrintSummary() {
	fmt.Fprintln(g.out)
	fmt.Fprintln(g.out, g.Summary())
	console.Flush(g.out)
}

func (g *Game) pause() {
	if g.options.DelayMs > 0 {
		// capped so that huge values do not overflow time.Duration
		ms := min(g.options.DelayMs, int64(math.MaxInt64/time.Millisecond))
		time.Sleep(time.Duration(ms) * time.Millisecond)
	}
}

// Player returns the hero.
func (g *Game) Player() *model.Player { return g.player }

// Outcome returns how the game ended (Running while it is not over).
func (g *Game) Outcome() Outcome { return g.outcome }

// Turn returns the number of the current turn.
func (g *Game) Turn() int { return g.turn }

// Location returns the location of the current turn, nil before turn 1.
func (g *Game) Location() *model.Location { return g.location }
