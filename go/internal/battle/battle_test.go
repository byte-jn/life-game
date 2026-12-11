package battle

import (
	"bytes"
	"io"
	"math"
	"math/rand/v2"
	"strings"
	"testing"

	"life-game/internal/catalog"
	"life-game/internal/model"
)

func near(a, b float64) bool { return math.Abs(a-b) < 1e-12 }

func fire(count int) *model.Enchantment {
	return model.NewEnchantment("Fire", count, model.ItemValues{DurabilityIncrease: -10, DamageIncrease: 15, CoolDownIncrease: 10})
}

func testCatalog(t *testing.T) *catalog.Catalog {
	t.Helper()
	data := &catalog.Data{}
	files := [][2]string{
		{"weapons", `{"name": "Hand", "durability": -1, "damage": 2, "coolDown": 0.8, "lootable": false}`},
		{"mobs", `{"name": "chicken", "health": 100}`},
		{"mobs", `{"name": "Demon King", "health": 100, "boss": true}`},
		{"locations", `{"name": "forest"}`},
		{"initialPlayer", `{"difficultyCode": 3, "health": 100}`},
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

func player(t *testing.T, cat *catalog.Catalog, health int, weapons ...*model.Weapon) *model.Player {
	t.Helper()
	p := cat.NewPlayer(3)
	p.Name = "Hero"
	p.Health = health
	p.MaxHealth = max(p.MaxHealth, health)
	p.Weapons = weapons
	p.Primary = p.BestWeapon()
	return p
}

func mob(name string, health, regeneration int, weapons ...*model.Weapon) *model.Mob {
	return &model.Mob{Name: name, Health: health, MaxHealth: health, RegenerationRate: regeneration, Weapons: weapons}
}

func rng(seed uint64) *rand.Rand { return rand.New(rand.NewPCG(seed, 0)) }

func TestEnchantmentFactorsArePoweredByCount(t *testing.T) {
	enchantments := []*model.Enchantment{fire(2)}
	if !near(DamageFactor(enchantments), 1.15*1.15) || !near(DurabilityFactor(enchantments), 0.81) ||
		!near(CoolDownFactor(enchantments), 1.21) || !near(Wear(enchantments), 1/0.81) {
		t.Fatal("factors are multiplied per count")
	}
	if DamageFactor(nil) != 1 || Wear(nil) != 1 {
		t.Fatal("no enchantment, no change")
	}
	broken := []*model.Enchantment{model.NewEnchantment("Corrosion", 1, model.ItemValues{DurabilityIncrease: -100})}
	if Wear(broken) != 100 {
		t.Fatalf("wear is limited: %v", Wear(broken))
	}
}

func TestDamageFormula(t *testing.T) {
	sword := model.NewWeapon("Sword", 100, 10, 1.2)
	cases := []struct {
		enchantments []*model.Enchantment
		multiplier   float64
		spread       float64
		want         int
	}{
		{[]*model.Enchantment{fire(1)}, 1.05, 1.0, 12}, // 12.075
		{nil, 1.5, 1.1, 17},                            // 16.5, half up
		{nil, 1.0, 0.9, 9},
		{nil, 0, 1.0, 1}, // never below 1
	}
	for _, c := range cases {
		if got := DamageWithSpread(sword, c.enchantments, c.multiplier, c.spread); got != c.want {
			t.Errorf("damage %v x %v = %d, want %d", c.multiplier, c.spread, got, c.want)
		}
	}
}

func TestRandomDamageStaysInSpread(t *testing.T) {
	sword := model.NewWeapon("Sword", 100, 100, 1.2)
	r := rng(7)
	for range 1000 {
		if hit := Damage(sword, nil, 1, r); hit < 90 || hit > 110 {
			t.Fatalf("hit %d", hit)
		}
	}
}

func TestCoolDownIsScaledAndLimited(t *testing.T) {
	bow := model.NewWeapon("Bow", 60, 8, 1)
	if !near(CoolDown(bow, []*model.Enchantment{fire(1)}), 1.1) {
		t.Fatal("cool down x 1.1")
	}
	if CoolDown(model.NewWeapon("Fast", 60, 8, 0.01), nil) != 0.1 {
		t.Fatal("at least 0.1 s")
	}
}

func TestStrongPlayerWinsAndWeaponBreaksToHand(t *testing.T) {
	cat := testCatalog(t)
	p := player(t, cat, 100, model.NewWeapon("Stick", 2, 10, 1))
	chicken := mob("chicken", 25, 0)
	var out bytes.Buffer
	result := Fight(p, chicken, cat, rng(1), &out)
	text := out.String()
	if result.Outcome != Won || p.Primary.Name != "Hand" || chicken.Health != 0 {
		t.Fatalf("result %+v\n%s", result, text)
	}
	for _, want := range []string{
		"Hero (100 HP, Stick) fights chicken (25 HP, Hand)",
		"Stick breaks!", "Hero now uses Hand.", "Hero defeats chicken after",
	} {
		if !strings.Contains(text, want) {
			t.Errorf("missing %q in\n%s", want, text)
		}
	}
	// the mob (Hand, 0.8 s) hits at most once per 0.8 s of battle time
	if float64(result.MobHits) > result.Seconds/0.8+1 {
		t.Fatalf("result %+v", result)
	}
}

func TestPlayerAttacksFirst(t *testing.T) {
	cat := testCatalog(t)
	p := player(t, cat, 1, model.NewWeapon("Club", -1, 1000, 0.8))
	result := Fight(p, mob("chicken", 50, 0), cat, rng(1), io.Discard)
	if result.Outcome != Won || result.MobHits != 0 || result.PlayerHits != 1 {
		t.Fatalf("result %+v", result)
	}
}

func TestSpareCopyIsUsedWhenWeaponBreaks(t *testing.T) {
	cat := testCatalog(t)
	stick := model.NewWeapon("Stick", 1, 1, 1)
	stick.Count = 3
	p := player(t, cat, 1000, stick)
	// two hits of 1 damage, each hit breaks one copy
	if Fight(p, mob("chicken", 2, 0), cat, rng(1), io.Discard).Outcome != Won {
		t.Fatal("the hero wins")
	}
	if p.Primary != stick || stick.Count != 1 || stick.Durability != 1 {
		t.Fatalf("weapons %v", p.Weapons)
	}
}

func TestUnbreakableWeaponKeepsDurability(t *testing.T) {
	cat := testCatalog(t)
	club := model.NewWeapon("Club", -1, 5, 1)
	p := player(t, cat, 1000, club)
	if Fight(p, mob("chicken", 100, 0), cat, rng(2), io.Discard).Outcome != Won {
		t.Fatal("the club wins")
	}
	if club.Durability != -1 || p.Primary != club {
		t.Fatalf("club %v", club)
	}
}

func TestMobWeaponBreaksAndMobUsesHand(t *testing.T) {
	cat := testCatalog(t)
	p := player(t, cat, 1000, model.NewWeapon("Feather", -1, 1, 1))
	axe := model.NewWeapon("Axe", 1, 3, 0.5)
	var out bytes.Buffer
	Fight(p, mob("orc", 5, 0, axe), cat, rng(3), &out)
	if !strings.Contains(out.String(), "orc's Axe breaks!") || !strings.Contains(out.String(), "orc hits with Hand") {
		t.Fatalf("output\n%s", out.String())
	}
}

func TestMobRegeneratesAndPlayerFlees(t *testing.T) {
	cat := testCatalog(t)
	p := player(t, cat, 1_000_000, model.NewWeapon("Feather", -1, 1, 1))
	p.EnemyDamageMultiplier = 0
	// regenerates 100 / 10 = 10 HP per second
	troll := mob("troll", 1000, 100)
	var out bytes.Buffer
	result := Fight(p, troll, cat, rng(3), &out)
	if result.Outcome != Fled || troll.Health < 999 || result.Seconds > 600 {
		t.Fatalf("result %+v troll %d", result, troll.Health)
	}
	if !strings.Contains(out.String(), "Hero is exhausted and retreats from troll.") {
		t.Fatal("retreat is reported")
	}
}

func TestWeakPlayerLosesAgainstBoss(t *testing.T) {
	cat := testCatalog(t)
	p := player(t, cat, 5, model.NewWeapon("Feather", -1, 1, 1))
	p.EnemyDamageMultiplier = 10
	king := mob("Demon King", 1000, 0)
	king.Boss = true
	var out bytes.Buffer
	result := Fight(p, king, cat, rng(3), &out)
	if result.Outcome != Lost || p.Health != 0 || !strings.Contains(out.String(), "Demon King defeats Hero after") {
		t.Fatalf("result %+v\n%s", result, out.String())
	}
}
