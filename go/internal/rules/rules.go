// Package rules holds all game constants (same values as Service/Rules.java)
// and the Java style rounding used by the game.
package rules

import "math"

const (
	// EventChance is the chance that a location triggers one of its events.
	EventChance = 0.7
	// EncounterChance is the chance per turn to meet a mob (after the event).
	EncounterChance = 0.5
	// KillsPerLevel is the number of kills needed per level.
	KillsPerLevel = 2
	// LevelHPBonus is the maxHealth bonus per level up (relative).
	LevelHPBonus = 0.10
	// LevelUpHeal is the healing on level up, as part of maxHealth.
	LevelUpHeal = 0.25
	// LevelDamageBonus is the damage bonus per level (relative, additive).
	LevelDamageBonus = 0.05
	// MobLevelScaling is the mob health bonus per player level above 1.
	MobLevelScaling = 0.08
	// DropChance is the chance that a defeated mob drops its weapon.
	DropChance = 0.25
	// BossAfterKills is the number of kills after which the boss appears.
	BossAfterKills = 12

	// DamageSpreadMin is the lower bound of the random damage spread.
	DamageSpreadMin = 0.9
	// DamageSpreadMax is the upper bound (exclusive) of the damage spread.
	DamageSpreadMax = 1.1
	// RespawnHealth is the health after a respawn, as part of maxHealth.
	RespawnHealth = 0.5
	// MobRegenDivisor: mobs regenerate regenerationRate / this per second.
	MobRegenDivisor = 10.0
	// MaxBattleSeconds is the safety limit for one battle (battle time).
	MaxBattleSeconds = 600.0
	// HiddenPathFactor reduces health loss with the info "Hidden Path".
	HiddenPathFactor = 0.5
	// BanditRumorFactor reduces health loss with the info "Bandit Rumor".
	BanditRumorFactor = 0.75
	// SafeRestFactor multiplies regeneration in the village with "Safe Rest".
	SafeRestFactor = 2.0

	// FallbackWeapon is used when nothing else is left.
	FallbackWeapon = "Hand"
	// RevivalGroup is the item group of totems that revive the player.
	RevivalGroup = "revival_tools"
	// TreasureGroup is the item group counted as loot.
	TreasureGroup = "treasure"
	// InfoHiddenPath halves health loss from events.
	InfoHiddenPath = "Hidden Path"
	// InfoBanditRumor reduces health loss from events by 25 %.
	InfoBanditRumor = "Bandit Rumor"
	// InfoSafeRest doubles regeneration in the village.
	InfoSafeRest = "Safe Rest"
	// Village is the location in which "Safe Rest" applies.
	Village = "village"
	// DefaultDifficulty is used when the console input ends.
	DefaultDifficulty = 3
	// DefaultName is the hero name used when the console input is empty.
	DefaultName = "Hero"
	// DefaultDelayMs is the default pause after each turn in milliseconds.
	DefaultDelayMs = 300
)

// RoundHalfUp rounds like Java's Math.round: half values are rounded up
// (towards positive infinity), also for negative numbers.
func RoundHalfUp(value float64) int {
	return int(math.Floor(value + 0.5))
}
