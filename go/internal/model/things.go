package model

import (
	"fmt"
	"math"

	"life-game/internal/rules"
)

// Item is a thing the player carries, e.g. a treasure or a totem.
type Item struct {
	Stack
	Description string `json:"description"`
	Group       string `json:"group"`
}

// NewItem returns one item.
func NewItem(name, description, group string) *Item {
	return &Item{Stack: Stack{Name: name, Count: 1}, Description: description, Group: group}
}

// Clone returns an independent copy.
func (i *Item) Clone() *Item { c := *i; return &c }

func (i *Item) String() string { return i.Label() }

// Info is a piece of knowledge, e.g. "Hidden Path".
type Info struct {
	Stack
	Description string `json:"description"`
	Group       string `json:"group"`
}

// NewInfo returns one info.
func NewInfo(name, description, group string) *Info {
	return &Info{Stack: Stack{Name: name, Count: 1}, Description: description, Group: group}
}

// Clone returns an independent copy.
func (i *Info) Clone() *Info { c := *i; return &c }

func (i *Info) String() string { return i.Label() }

// ItemValues is the change of an enchantment in percent, e.g.
// damageIncrease 15 means +15 %.
type ItemValues struct {
	DurabilityIncrease float64 `json:"durabilityIncrease"`
	DamageIncrease     float64 `json:"damageIncrease"`
	CoolDownIncrease   float64 `json:"coolDownIncrease"`
}

// DurabilityFactor is e.g. 0.9 for -10 %.
func (v ItemValues) DurabilityFactor() float64 { return (v.DurabilityIncrease + 100) / 100 }

// DamageFactor is e.g. 1.15 for +15 %.
func (v ItemValues) DamageFactor() float64 { return (v.DamageIncrease + 100) / 100 }

// CoolDownFactor is e.g. 1.1 for +10 %.
func (v ItemValues) CoolDownFactor() float64 { return (v.CoolDownIncrease + 100) / 100 }

// Enchantment changes damage, cool down and wear; every copy applies its
// factors once more.
type Enchantment struct {
	Stack
	Description string `json:"description"`
	// Change is nil if missing in the JSON (reported by the validation).
	Change *ItemValues `json:"change"`
}

// NewEnchantment returns count copies of an enchantment.
func NewEnchantment(name string, count int, change ItemValues) *Enchantment {
	return &Enchantment{Stack: Stack{Name: name, Count: count}, Change: &change}
}

// Values returns the change, or no change at all if missing.
func (e *Enchantment) Values() ItemValues {
	if e.Change == nil {
		return ItemValues{}
	}
	return *e.Change
}

// Clone returns an independent copy.
func (e *Enchantment) Clone() *Enchantment {
	c := *e
	if e.Change != nil {
		change := *e.Change
		c.Change = &change
	}
	return &c
}

func (e *Enchantment) String() string { return e.Label() }

// Weapon is a weapon. A negative durability means unbreakable. Count is the
// number of copies: when one breaks and more are left, the next copy is used.
type Weapon struct {
	Stack
	Durability    float64 `json:"durability"`
	MaxDurability float64 `json:"-"`
	Damage        float64 `json:"damage"`
	CoolDown      float64 `json:"coolDown"`
	// Lootable is false for weapons that can not be found (Hand, boss weapons).
	Lootable bool `json:"lootable"`
}

// NewWeapon returns one lootable weapon.
func NewWeapon(name string, durability, damage, coolDown float64) *Weapon {
	return &Weapon{
		Stack:         Stack{Name: name, Count: 1},
		Durability:    durability,
		MaxDurability: durability,
		Damage:        damage,
		CoolDown:      coolDown,
		Lootable:      true,
	}
}

// Clone returns an independent copy (with the current durability).
func (w *Weapon) Clone() *Weapon { c := *w; return &c }

// IsUnbreakable reports whether the weapon has a negative durability.
func (w *Weapon) IsUnbreakable() bool { return w.MaxDurability < 0 }

// Wear lowers the durability by the wear of one hit. A broken copy is
// replaced by the next spare copy. It returns true if the last copy broke
// (the weapon is gone).
func (w *Weapon) Wear(amount float64) bool {
	if w.IsUnbreakable() {
		return false
	}
	w.Durability -= amount
	if w.Durability > 1e-9 {
		return false
	}
	w.Decrease(1)
	if w.IsEmpty() {
		w.Durability = 0
		return true
	}
	w.Durability = w.MaxDurability
	return false
}

// DamagePerSecond of battle time, used to pick the best weapon.
func (w *Weapon) DamagePerSecond() float64 {
	if w.CoolDown > 0 {
		return w.Damage / w.CoolDown
	}
	return w.Damage
}

// String is "Sword (87)", "Sword x2 (87)" or "Hand" for unbreakable weapons.
func (w *Weapon) String() string {
	if w.IsUnbreakable() {
		return w.Label()
	}
	return fmt.Sprintf("%s (%d)", w.Label(), rules.RoundHalfUp(math.Max(0, w.Durability)))
}
