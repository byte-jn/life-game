package model

import "life-game/internal/rules"

// DeathOutcome is the result of Player.CheckDeath.
type DeathOutcome int

const (
	// Alive: health is above zero.
	Alive DeathOutcome = iota
	// Totem: a totem was used up, health is full again.
	Totem
	// Respawn: the player respawned with half health.
	Respawn
	// Dead: dead for good.
	Dead
)

// Player is the hero. The JSON files in initialPlayer/ describe one
// difficulty each and name weapons, enchantments, items and infos; the
// catalog resolves these names and calls Init.
type Player struct {
	DifficultySlogan      string  `json:"difficultySlogan"`
	Difficulty            string  `json:"difficulty"`
	DifficultyCode        int     `json:"difficultyCode"`
	Name                  string  `json:"name"`
	Health                int     `json:"health"`
	RegenerationRate      int     `json:"regenerationRate"`
	EnemyDamageMultiplier float64 `json:"enemyDamageMultiplier"`
	NoRespawn             bool    `json:"noRespawn"`
	// Respawns is the maximum number of respawns, nil = unlimited.
	// Ignored with NoRespawn.
	Respawns         *int     `json:"respawns"`
	WeaponNames      []string `json:"weapon"`
	EnchantmentNames []string `json:"enchantments"`
	ItemNames        []string `json:"items"`
	InfoNames        []string `json:"infos"`

	MaxHealth int `json:"-"`
	// Weapons is never empty after Init: it holds at least the fallback.
	Weapons      []*Weapon      `json:"-"`
	Primary      *Weapon        `json:"-"`
	Enchantments []*Enchantment `json:"-"`
	Items        []*Item        `json:"-"`
	Infos        []*Info        `json:"-"`
	Dead         bool           `json:"-"`
	Deaths       int            `json:"-"`
	Level        int            `json:"-"`
	Kills        int            `json:"-"`
}

// Init makes the player a fresh level 1 player: the fallback weapon is
// used if there is no weapon, the best weapon becomes primary.
func (p *Player) Init(fallback *Weapon) {
	if len(p.Weapons) == 0 {
		p.Weapons = []*Weapon{fallback.Clone()}
	}
	p.Primary = p.BestWeapon()
	p.MaxHealth = p.Health
	p.Dead = false
	p.Deaths = 0
	p.Level = 1
	p.Kills = 0
}

// Clone returns a deep copy; Primary points into the copied weapons.
func (p *Player) Clone() *Player {
	c := *p
	c.WeaponNames = append([]string(nil), p.WeaponNames...)
	c.EnchantmentNames = append([]string(nil), p.EnchantmentNames...)
	c.ItemNames = append([]string(nil), p.ItemNames...)
	c.InfoNames = append([]string(nil), p.InfoNames...)
	if p.Respawns != nil {
		respawns := *p.Respawns
		c.Respawns = &respawns
	}
	c.Weapons = CloneAll(p.Weapons)
	c.Primary = nil
	for i, weapon := range p.Weapons {
		if weapon == p.Primary {
			c.Primary = c.Weapons[i]
		}
	}
	c.Enchantments = CloneAll(p.Enchantments)
	c.Items = CloneAll(p.Items)
	c.Infos = CloneAll(p.Infos)
	return &c
}

// BestWeapon returns the weapon with the highest damage per second (the
// first wins on ties, empty stacks are skipped).
func (p *Player) BestWeapon() *Weapon {
	var best *Weapon
	for _, weapon := range p.Weapons {
		if !weapon.IsEmpty() && (best == nil || weapon.DamagePerSecond() > best.DamagePerSecond()) {
			best = weapon
		}
	}
	return best
}

// AddWeapon adds a weapon (stacking by name), drops the fallback weapon
// once a real weapon is owned and makes the best weapon primary.
func (p *Player) AddWeapon(weapon *Weapon) *Weapon {
	var owned *Weapon
	p.Weapons, owned = AddOrStack(p.Weapons, weapon)
	if hand, ok := FindByName(p.Weapons, rules.FallbackWeapon); ok && len(p.Weapons) > 1 {
		p.Weapons = Remove(p.Weapons, hand)
	}
	p.Primary = p.BestWeapon()
	return owned
}

// RemoveBrokenWeapon removes a broken weapon; the best remaining one or the
// fallback weapon becomes primary.
func (p *Player) RemoveBrokenWeapon(broken, fallback *Weapon) {
	p.Weapons = Remove(p.Weapons, broken)
	if len(p.Weapons) == 0 {
		p.Weapons = append(p.Weapons, fallback.Clone())
	}
	p.Primary = p.BestWeapon()
}

// DamageFactor from the level: 1 + LevelDamageBonus per level above 1.
func (p *Player) DamageFactor() float64 {
	return 1 + rules.LevelDamageBonus*float64(p.Level-1)
}

// Heal heals by the amount, never above MaxHealth. Does nothing when dead.
func (p *Player) Heal(amount int) {
	if amount <= 0 || p.Dead {
		return
	}
	p.Health = min(p.MaxHealth, p.Health+amount)
}

// CheckDeath handles health <= 0: a totem is used up and heals to full
// health; without totem the player respawns with half health (deaths + 1),
// unless respawning is not possible, then the player is dead for good.
func (p *Player) CheckDeath() DeathOutcome {
	if p.Dead {
		return Dead
	}
	if p.Health > 0 {
		return Alive
	}
	for _, item := range p.Items {
		if item.Group == rules.RevivalGroup && !item.IsEmpty() {
			item.Decrease(1)
			if item.IsEmpty() {
				p.Items = Remove(p.Items, item)
			}
			p.Health = p.MaxHealth
			return Totem
		}
	}
	if p.CanRespawn() {
		p.Deaths++
		p.Health = max(1, rules.RoundHalfUp(float64(p.MaxHealth)*rules.RespawnHealth))
		return Respawn
	}
	p.Health = 0
	p.Dead = true
	return Dead
}

// CanRespawn reports whether the player may respawn once more.
func (p *Player) CanRespawn() bool {
	return !p.NoRespawn && (p.Respawns == nil || p.Deaths < *p.Respawns)
}

// RespawnsLeft returns the respawns left, or -1 for unlimited.
func (p *Player) RespawnsLeft() int {
	if p.NoRespawn {
		return 0
	}
	if p.Respawns == nil {
		return -1
	}
	return max(0, *p.Respawns-p.Deaths)
}

// IsAlive reports whether the player is not dead for good.
func (p *Player) IsAlive() bool { return !p.Dead }

// AddKill counts a kill. Every KillsPerLevel kills the player levels up.
// It returns true on level up.
func (p *Player) AddKill() bool {
	p.Kills++
	if p.Kills%rules.KillsPerLevel == 0 {
		p.LevelUp()
		return true
	}
	return false
}

// LevelUp raises maxHealth by LevelHPBonus and heals LevelUpHeal of
// maxHealth; the damage bonus comes from the level.
func (p *Player) LevelUp() {
	p.Level++
	p.MaxHealth = rules.RoundHalfUp(float64(p.MaxHealth) * (1 + rules.LevelHPBonus))
	p.Heal(rules.RoundHalfUp(float64(p.MaxHealth) * rules.LevelUpHeal))
}

// Knows reports whether the player knows the info.
func (p *Player) Knows(info string) bool {
	return ContainsName(p.Infos, info)
}

// LootCount is the number of treasure items (group "treasure").
func (p *Player) LootCount() int {
	loot := 0
	for _, item := range p.Items {
		if item.Group == rules.TreasureGroup {
			loot += item.Count
		}
	}
	return loot
}
