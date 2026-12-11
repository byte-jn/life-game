package model

import (
	"math"
	"testing"

	"life-game/internal/rules"
)

func near(a, b float64) bool { return math.Abs(a-b) < 1e-12 }

func TestAddOrStackIncreasesExistingEntry(t *testing.T) {
	var items []*Item
	items, first := AddOrStack(items, NewItem("Gold Coin", "", "treasure"))
	items, _ = AddOrStack(items, NewItem("Gemstone", "", "treasure"))
	items, owned := AddOrStack(items, NewItem("Gold Coin", "", "treasure"))
	if len(items) != 2 || owned != first || first.Count != 2 {
		t.Fatalf("got %v", items)
	}
	if got := ListOrNone(items); got != "Gold Coin x2, Gemstone" {
		t.Errorf("ListOrNone = %q", got)
	}
	if got := ListOrNone([]*Item{}); got != "-" {
		t.Errorf("empty ListOrNone = %q", got)
	}
}

func TestStackingWorksForWeaponsAndEnchantments(t *testing.T) {
	weapons := []*Weapon{NewWeapon("Sword", 100, 10, 1.2)}
	weapons, _ = AddOrStack(weapons, NewWeapon("Sword", 100, 10, 1.2))
	if len(weapons) != 1 || weapons[0].Count != 2 {
		t.Fatalf("weapons = %v", weapons)
	}
	var enchantments []*Enchantment
	enchantments, _ = AddOrStack(enchantments, NewEnchantment("Fire", 1, ItemValues{}))
	enchantments, _ = AddOrStack(enchantments, NewEnchantment("Fire", 1, ItemValues{}))
	if fire, ok := FindByName(enchantments, "Fire"); !ok || fire.Count != 2 || fire.String() != "Fire x2" {
		t.Fatalf("enchantments = %v", enchantments)
	}
}

func TestDecreaseNeverGoesBelowZero(t *testing.T) {
	coin := NewItem("Gold Coin", "", "treasure")
	coin.Decrease(5)
	if coin.Count != 0 || !coin.IsEmpty() {
		t.Fatalf("count = %d", coin.Count)
	}
}

func TestWeaponWearUsesSpareCopies(t *testing.T) {
	sword := NewWeapon("Sword", 2, 10, 1)
	sword.Count = 2
	if sword.Wear(1) {
		t.Fatal("not broken after one hit")
	}
	if sword.Wear(1) {
		t.Fatal("first copy breaks, the spare copy is used")
	}
	if sword.Count != 1 || sword.Durability != 2 {
		t.Fatalf("count %d durability %v", sword.Count, sword.Durability)
	}
	if sword.Wear(1) || !sword.Wear(1) || !sword.IsEmpty() {
		t.Fatal("the last copy breaks")
	}
}

func TestUnbreakableWeaponNeverBreaks(t *testing.T) {
	hand := NewWeapon("Hand", -1, 2, 0.8)
	for range 1000 {
		if hand.Wear(1) {
			t.Fatal("Hand broke")
		}
	}
	if hand.Durability != -1 || hand.String() != "Hand" {
		t.Fatalf("hand = %v (%v)", hand, hand.Durability)
	}
}

func TestWeaponStringShowsDurability(t *testing.T) {
	sword := NewWeapon("Sword", 100, 10, 1.2)
	sword.Wear(12.5)
	if sword.String() != "Sword (88)" {
		t.Errorf("got %q", sword.String())
	}
	sword.Count = 3
	if sword.String() != "Sword x3 (88)" {
		t.Errorf("got %q", sword.String())
	}
}

func TestItemValuesArePercent(t *testing.T) {
	values := ItemValues{DurabilityIncrease: -10, DamageIncrease: 15, CoolDownIncrease: 10}
	if !near(values.DurabilityFactor(), 0.9) || !near(values.DamageFactor(), 1.15) || !near(values.CoolDownFactor(), 1.1) {
		t.Fatalf("factors %v %v %v", values.DurabilityFactor(), values.DamageFactor(), values.CoolDownFactor())
	}
	if (&Enchantment{}).Values() != (ItemValues{}) {
		t.Error("missing change means no change")
	}
}

func TestEffectTimesAndGroup(t *testing.T) {
	treasure := "treasure"
	effect := EventEffect{Name: EffectGainItem, Value: 0, Group: &treasure}
	if effect.Times() != 1 || !effect.InGroup("treasure") || effect.InGroup("other") {
		t.Fatal("value 0 applies once, group filters")
	}
	if !(EventEffect{Value: 3}).InGroup("anything") || (EventEffect{Value: 3}).Times() != 3 {
		t.Fatal("no group matches everything")
	}
	for _, name := range KnownEffects {
		if !IsKnownEffect(name) {
			t.Errorf("%s unknown", name)
		}
	}
	if IsKnownEffect("teleport") {
		t.Error("teleport is not an effect")
	}
}

func zombie() *Mob {
	return &Mob{Name: "zombie", Health: 150, MaxHealth: 150, RegenerationRate: 10,
		WeaponNames: []string{"Stone Axe"}, Weapons: []*Weapon{NewWeapon("Stone Axe", 120, 9, 1.5)}}
}

func TestSpawnScalesHealthWithPlayerLevel(t *testing.T) {
	mob := zombie()
	if mob.Spawn(1).Health != 150 {
		t.Fatal("level 1 keeps the health")
	}
	// 150 * (1 + 0.08 * 2) = 174
	spawned := mob.Spawn(3)
	if spawned.Health != 174 || spawned.MaxHealth != 174 {
		t.Fatalf("spawned %d/%d", spawned.Health, spawned.MaxHealth)
	}
	spawned.Weapons[0].Wear(50)
	if mob.Health != 150 || mob.Weapons[0].Durability != 120 {
		t.Fatal("the template is unchanged")
	}
}

func hand() *Weapon {
	w := NewWeapon(rules.FallbackWeapon, -1, 2, 0.8)
	w.Lootable = false
	return w
}

func newPlayer(health int, respawns *int, noRespawn bool) *Player {
	p := &Player{Name: "Hero", Health: health, RegenerationRate: 10, Respawns: respawns, NoRespawn: noRespawn,
		Weapons: []*Weapon{NewWeapon("Sword", 100, 10, 1.2)}}
	p.Init(hand())
	return p
}

func intPtr(v int) *int { return &v }

func totem() *Item { return NewItem("Totem Of Undying", "", rules.RevivalGroup) }

func TestHealNeverExceedsMaxHealth(t *testing.T) {
	p := newPlayer(1000, nil, false)
	p.Health = 990
	p.Heal(50)
	if p.Health != 1000 {
		t.Fatalf("health %d", p.Health)
	}
	p.Heal(-5)
	if p.Health != 1000 {
		t.Fatal("negative heal does nothing")
	}
}

func TestLevelUpEveryTwoKills(t *testing.T) {
	p := newPlayer(1000, nil, false)
	p.Health = 500
	if p.AddKill() {
		t.Fatal("no level up after one kill")
	}
	if !p.AddKill() || p.Level != 2 || p.MaxHealth != 1100 {
		t.Fatalf("level %d max %d", p.Level, p.MaxHealth)
	}
	// heals round(1100 * 0.25) = 275
	if p.Health != 775 || !near(p.DamageFactor(), 1.05) {
		t.Fatalf("health %d factor %v", p.Health, p.DamageFactor())
	}
	p.LevelUp()
	if p.MaxHealth != 1210 || p.Health != 1078 {
		t.Fatalf("health %d/%d", p.Health, p.MaxHealth)
	}
}

func TestLevelUpHealIsCapped(t *testing.T) {
	p := newPlayer(1000, nil, false)
	p.LevelUp()
	if p.Health != 1100 {
		t.Fatalf("health %d", p.Health)
	}
}

func TestAlivePlayerIsUnchanged(t *testing.T) {
	p := newPlayer(1000, intPtr(1), false)
	p.Items = append(p.Items, totem())
	if p.CheckDeath() != Alive || p.Health != 1000 || len(p.Items) != 1 || p.Deaths != 0 {
		t.Fatal("alive players keep everything")
	}
}

func TestTotemIsUsedBeforeRespawn(t *testing.T) {
	p := newPlayer(1000, intPtr(1), false)
	p.Items = append(p.Items, totem())
	p.Health = 0
	if p.CheckDeath() != Totem || p.Health != 1000 || len(p.Items) != 0 || p.Deaths != 0 {
		t.Fatalf("health %d items %v deaths %d", p.Health, p.Items, p.Deaths)
	}
}

func TestTotemBeatsPermadeath(t *testing.T) {
	p := newPlayer(800, nil, true)
	stack := totem()
	stack.Count = 2
	p.Items = append(p.Items, stack)
	p.Health = 0
	if p.CheckDeath() != Totem || !p.IsAlive() || stack.Count != 1 {
		t.Fatal("the totem saves the hero also with permadeath")
	}
}

func TestRespawnWithHalfHealthUntilLimit(t *testing.T) {
	p := newPlayer(1000, intPtr(1), false)
	p.Health = 0
	if p.CheckDeath() != Respawn || p.Health != 500 || p.Deaths != 1 || p.RespawnsLeft() != 0 {
		t.Fatalf("health %d deaths %d", p.Health, p.Deaths)
	}
	p.Health = 0
	if p.CheckDeath() != Dead || p.IsAlive() || p.CheckDeath() != Dead {
		t.Fatal("no respawn left")
	}
	p.Heal(100)
	if p.Health != 0 {
		t.Fatal("dead players do not heal")
	}
}

func TestUnlimitedRespawnsWithoutLimit(t *testing.T) {
	p := newPlayer(1000, nil, false)
	for range 50 {
		p.Health = 0
		if p.CheckDeath() != Respawn {
			t.Fatal("unlimited respawns")
		}
	}
	if p.RespawnsLeft() != -1 || p.Deaths != 50 {
		t.Fatalf("left %d deaths %d", p.RespawnsLeft(), p.Deaths)
	}
}

func TestPermadeathWithNoRespawn(t *testing.T) {
	p := newPlayer(800, intPtr(5), true)
	p.Health = 0
	if p.CheckDeath() != Dead || p.Deaths != 0 || p.RespawnsLeft() != 0 {
		t.Fatal("noRespawn means permadeath")
	}
}

func TestHandIsReplacedByRealWeaponAndComesBack(t *testing.T) {
	p := &Player{Health: 100}
	p.Init(hand())
	if p.Primary.Name != "Hand" {
		t.Fatal("no weapon means Hand")
	}
	p.AddWeapon(NewWeapon("Bow", 60, 8, 1))
	if len(p.Weapons) != 1 || p.Primary.Name != "Bow" {
		t.Fatalf("weapons %v", p.Weapons)
	}
	p.RemoveBrokenWeapon(p.Primary, hand())
	if p.Primary.Name != "Hand" || len(p.Weapons) != 1 {
		t.Fatalf("weapons %v", p.Weapons)
	}
}

func TestBestWeaponBecomesPrimary(t *testing.T) {
	p := newPlayer(100, nil, false)
	p.AddWeapon(NewWeapon("DiamondSword", 300, 20, 1))
	if p.Primary.Name != "DiamondSword" {
		t.Fatal("the best weapon becomes primary")
	}
	p.AddWeapon(NewWeapon("Bow", 60, 8, 1))
	if p.Primary.Name != "DiamondSword" {
		t.Fatal("a worse weapon does not")
	}
	p.RemoveBrokenWeapon(p.Primary, hand())
	if p.Primary.Name != "Sword" {
		t.Fatalf("primary %v", p.Primary)
	}
}

func TestPlayerCloneIsIndependent(t *testing.T) {
	p := newPlayer(100, intPtr(2), false)
	p.Items = append(p.Items, totem())
	c := p.Clone()
	if c.Primary != c.Weapons[0] || c.Primary == p.Primary {
		t.Fatal("primary points into the copied weapons")
	}
	c.Primary.Wear(10)
	c.Items[0].Increase(1)
	*c.Respawns = 7
	if p.Primary.Durability != 100 || p.Items[0].Count != 1 || *p.Respawns != 2 {
		t.Fatal("the original is unchanged")
	}
}
