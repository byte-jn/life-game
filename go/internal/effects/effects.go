// Package effects applies event effects to the player and holds the
// passive info effects.
package effects

import (
	"fmt"
	"io"
	"math/rand/v2"

	"life-game/internal/catalog"
	"life-game/internal/model"
	"life-game/internal/rules"
)

// ReducedDamage is the health loss, reduced by known infos: "Hidden Path"
// halves it, "Bandit Rumor" reduces it by 25 % (both together: x 0.375).
func ReducedDamage(player *model.Player, damage int) int {
	factor := 1.0
	if player.Knows(rules.InfoHiddenPath) {
		factor *= rules.HiddenPathFactor
	}
	if player.Knows(rules.InfoBanditRumor) {
		factor *= rules.BanditRumorFactor
	}
	return rules.RoundHalfUp(float64(damage) * factor)
}

// Regeneration per turn; "Safe Rest" doubles it in the village.
func Regeneration(player *model.Player, location string) int {
	amount := player.RegenerationRate
	if location == rules.Village && player.Knows(rules.InfoSafeRest) {
		amount = rules.RoundHalfUp(float64(amount) * rules.SafeRestFactor)
	}
	return amount
}

// pick returns a random entry, or false for an empty list.
func pick[T any](candidates []T, rng *rand.Rand) (T, bool) {
	if len(candidates) == 0 {
		var zero T
		return zero, false
	}
	return candidates[rng.IntN(len(candidates))], true
}

// Apply applies one effect to the player.
func Apply(effect model.EventEffect, player *model.Player, cat *catalog.Catalog, rng *rand.Rand, out io.Writer) error {
	switch effect.Name {
	case model.EffectLoseHealth:
		damage := effect.Value
		reduced := max(0, ReducedDamage(player, damage))
		player.Health = max(0, player.Health-reduced)
		if reduced < damage {
			fmt.Fprintf(out, "%s knows the area and loses only %d health instead of %d.\n",
				player.Name, reduced, damage)
		} else {
			fmt.Fprintf(out, "%s loses %d health.\n", player.Name, reduced)
		}
	case model.EffectHeal:
		before := player.Health
		player.Heal(max(0, effect.Value))
		fmt.Fprintf(out, "%s recovers %d health.\n", player.Name, player.Health-before)
	case model.EffectGainItem:
		for range effect.Times() {
			var candidates []*model.Item
			for _, item := range cat.Items() {
				if effect.InGroup(item.Group) {
					candidates = append(candidates, item)
				}
			}
			if item, ok := pick(candidates, rng); ok {
				player.Items, _ = model.AddOrStack(player.Items, item.Clone())
				fmt.Fprintf(out, "%s finds: %s\n", player.Name, item.Name)
			}
		}
	case model.EffectGainInfo:
		// only infos the player does not know yet; infos do not stack
		for range effect.Times() {
			var candidates []*model.Info
			for _, info := range cat.Infos() {
				if effect.InGroup(info.Group) && !player.Knows(info.Name) {
					candidates = append(candidates, info)
				}
			}
			info, ok := pick(candidates, rng)
			if !ok {
				fmt.Fprintf(out, "%s has heard it all before.\n", player.Name)
				continue
			}
			player.Infos = append(player.Infos, info.Clone())
			fmt.Fprintf(out, "%s learns: %s - %s\n", player.Name, info.Name, info.Description)
		}
	case model.EffectGainWeapon:
		for range effect.Times() {
			var candidates []*model.Weapon
			for _, weapon := range cat.Weapons() {
				if weapon.Lootable {
					candidates = append(candidates, weapon)
				}
			}
			if weapon, ok := pick(candidates, rng); ok {
				player.AddWeapon(weapon.Clone())
				fmt.Fprintf(out, "%s finds a weapon: %s. Primary weapon: %s\n",
					player.Name, weapon.Name, player.Primary.Name)
			}
		}
	case model.EffectGainEnchantment:
		for range effect.Times() {
			if enchantment, ok := pick(cat.Enchantments(), rng); ok {
				var owned *model.Enchantment
				player.Enchantments, owned = model.AddOrStack(player.Enchantments, enchantment.Clone())
				fmt.Fprintf(out, "%s gains an enchantment: %s\n", player.Name, owned)
			}
		}
	default:
		return fmt.Errorf("Unknown effect '%s'", effect.Name)
	}
	return nil
}
