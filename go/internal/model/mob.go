package model

import "life-game/internal/rules"

// Mob is an enemy. The JSON fields name weapons and enchantments; the
// catalog resolves them into Weapons and Enchantments. MaxHealth is not
// stored in the JSON, it is the initial health.
type Mob struct {
	Name             string   `json:"name"`
	Health           int      `json:"health"`
	RegenerationRate int      `json:"regenerationRate"`
	Boss             bool     `json:"boss"`
	WeaponNames      []string `json:"weapon"`
	EnchantmentNames []string `json:"enchantments"`

	MaxHealth    int            `json:"-"`
	Weapons      []*Weapon      `json:"-"`
	Enchantments []*Enchantment `json:"-"`
}

// Clone returns a deep copy.
func (m *Mob) Clone() *Mob {
	c := *m
	c.WeaponNames = append([]string(nil), m.WeaponNames...)
	c.EnchantmentNames = append([]string(nil), m.EnchantmentNames...)
	c.Weapons = CloneAll(m.Weapons)
	c.Enchantments = CloneAll(m.Enchantments)
	return &c
}

// Spawn returns a fresh copy for a fight. Health grows by MobLevelScaling
// per player level above 1.
func (m *Mob) Spawn(playerLevel int) *Mob {
	mob := m.Clone()
	scale := 1 + rules.MobLevelScaling*float64(playerLevel-1)
	mob.Health = rules.RoundHalfUp(float64(m.MaxHealth) * scale)
	mob.MaxHealth = mob.Health
	return mob
}
