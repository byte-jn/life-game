// Package battle implements the time based battle between the player and
// one mob.
//
// Each side attacks in the rhythm of its weapon's cool down, the player
// attacks first (also on ties). Damage = weapon damage x enchantment factor
// x level factor x random 0.9-1.1; mob damage uses enemyDamageMultiplier
// instead of the level factor. Every hit wears the weapon by
// 1 / durabilityFactor; a broken weapon is replaced by the best remaining
// one or by "Hand". The mob regenerates regenerationRate / 10 per second.
package battle

import (
	"fmt"
	"io"
	"math"
	"math/rand/v2"

	"life-game/internal/catalog"
	"life-game/internal/model"
	"life-game/internal/rules"
)

// Outcome tells how a battle ended.
type Outcome int

const (
	// Won: the mob has no health left.
	Won Outcome = iota
	// Lost: the player has no health left.
	Lost
	// Fled: the battle took longer than MaxBattleSeconds.
	Fled
)

// Result of a battle.
type Result struct {
	Outcome    Outcome
	Seconds    float64
	PlayerHits int
	MobHits    int
}

func product(enchantments []*model.Enchantment, factor func(model.ItemValues) float64) float64 {
	result := 1.0
	for _, enchantment := range enchantments {
		result *= math.Pow(factor(enchantment.Values()), float64(enchantment.Count))
	}
	return result
}

// DamageFactor is the product of all enchantment damage factors, each to
// the power of its count.
func DamageFactor(enchantments []*model.Enchantment) float64 {
	return product(enchantments, model.ItemValues.DamageFactor)
}

// DurabilityFactor is the product of all enchantment durability factors.
func DurabilityFactor(enchantments []*model.Enchantment) float64 {
	return product(enchantments, model.ItemValues.DurabilityFactor)
}

// CoolDownFactor is the product of all enchantment cool down factors.
func CoolDownFactor(enchantments []*model.Enchantment) float64 {
	return product(enchantments, model.ItemValues.CoolDownFactor)
}

// Wear of one hit: 1 / durabilityFactor.
func Wear(enchantments []*model.Enchantment) float64 {
	return 1.0 / math.Max(0.01, DurabilityFactor(enchantments))
}

// CoolDown is the time until the next attack with this weapon (at least 0.1 s).
func CoolDown(weapon *model.Weapon, enchantments []*model.Enchantment) float64 {
	return math.Max(0.1, weapon.CoolDown*CoolDownFactor(enchantments))
}

// DamageWithSpread is the damage of one hit for a given spread value
// (0.9 - 1.1), at least 1.
func DamageWithSpread(weapon *model.Weapon, enchantments []*model.Enchantment, multiplier, spread float64) int {
	value := weapon.Damage * DamageFactor(enchantments) * multiplier * spread
	return max(1, rules.RoundHalfUp(value))
}

// Damage of one hit with a random spread, at least 1.
func Damage(weapon *model.Weapon, enchantments []*model.Enchantment, multiplier float64, rng *rand.Rand) int {
	spread := rules.DamageSpreadMin + rng.Float64()*(rules.DamageSpreadMax-rules.DamageSpreadMin)
	return DamageWithSpread(weapon, enchantments, multiplier, spread)
}

// mobWeapon is the first weapon of the mob, or "Hand" if it has none.
func mobWeapon(mob *model.Mob, cat *catalog.Catalog) *model.Weapon {
	if len(mob.Weapons) == 0 {
		return cat.FallbackWeapon()
	}
	return mob.Weapons[0]
}

// Fight lets the player fight the mob until one side has no health left or
// the time limit is reached.
func Fight(player *model.Player, mob *model.Mob, cat *catalog.Catalog, rng *rand.Rand, out io.Writer) Result {
	weapon := mobWeapon(mob, cat)
	fmt.Fprintf(out, "%s (%d HP, %s) fights %s (%d HP, %s)\n",
		player.Name, player.Health, player.Primary.Name, mob.Name, mob.Health, weapon.Name)

	var time, nextPlayer, nextMob, regenBuffer float64
	playerHits, mobHits := 0, 0

	for player.Health > 0 && mob.Health > 0 {
		playerTurn := nextPlayer <= nextMob
		now := nextMob
		if playerTurn {
			now = nextPlayer
		}
		if now > rules.MaxBattleSeconds {
			fmt.Fprintf(out, "%s is exhausted and retreats from %s.\n", player.Name, mob.Name)
			return Result{Outcome: Fled, Seconds: time, PlayerHits: playerHits, MobHits: mobHits}
		}

		regenBuffer += (now - time) * float64(mob.RegenerationRate) / rules.MobRegenDivisor
		time = now
		// truncation towards zero, like Java's (int) cast
		if regen := int(regenBuffer); regen > 0 {
			regenBuffer -= float64(regen)
			mob.Health = min(mob.MaxHealth, mob.Health+regen)
		}

		if playerTurn {
			used := player.Primary
			hit := Damage(used, player.Enchantments, player.DamageFactor(), rng)
			mob.Health = max(0, mob.Health-hit)
			playerHits++
			fmt.Fprintf(out, "  %s hits with %s for %d (%s %d HP)\n",
				player.Name, used.Name, hit, mob.Name, mob.Health)
			if used.Wear(Wear(player.Enchantments)) {
				fmt.Fprintf(out, "  %s breaks!\n", used.Name)
				player.RemoveBrokenWeapon(used, cat.FallbackWeapon())
				fmt.Fprintf(out, "  %s now uses %s.\n", player.Name, player.Primary.Name)
			}
			nextPlayer = now + CoolDown(player.Primary, player.Enchantments)
		} else {
			hit := Damage(weapon, mob.Enchantments, player.EnemyDamageMultiplier, rng)
			player.Health = max(0, player.Health-hit)
			mobHits++
			fmt.Fprintf(out, "  %s hits with %s for %d (%s %d HP)\n",
				mob.Name, weapon.Name, hit, player.Name, player.Health)
			if weapon.Wear(Wear(mob.Enchantments)) {
				fmt.Fprintf(out, "  %s's %s breaks!\n", mob.Name, weapon.Name)
				mob.Weapons = model.Remove(mob.Weapons, weapon)
				weapon = mobWeapon(mob, cat)
			}
			nextMob = now + CoolDown(weapon, mob.Enchantments)
		}
	}

	outcome := Lost
	winner := fmt.Sprintf("%s defeats %s", mob.Name, player.Name)
	if mob.Health <= 0 {
		outcome = Won
		winner = fmt.Sprintf("%s defeats %s", player.Name, mob.Name)
	}
	fmt.Fprintf(out, "  %s after %.1f s of battle.\n", winner, time)
	return Result{Outcome: outcome, Seconds: time, PlayerHits: playerHits, MobHits: mobHits}
}
