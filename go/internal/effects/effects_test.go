package effects

import (
	"bytes"
	"math/rand/v2"
	"strings"
	"testing"

	"life-game/internal/catalog"
	"life-game/internal/model"
	"life-game/internal/rules"
)

func testCatalog(t *testing.T) *catalog.Catalog {
	t.Helper()
	data := &catalog.Data{}
	files := [][2]string{
		{"weapons", `{"name": "Hand", "durability": -1, "damage": 2, "coolDown": 0.8, "lootable": false}`},
		{"weapons", `{"name": "Hellfire Scythe", "durability": -1, "damage": 40, "coolDown": 1.6, "lootable": false}`},
		{"weapons", `{"name": "DiamondSword", "durability": 300, "damage": 20, "coolDown": 1.0}`},
		{"enchantments", `{"name": "Fire", "change": {"damageIncrease": 15}}`},
		{"items", `{"name": "Gold Coin", "group": "treasure"}`},
		{"items", `{"name": "Totem Of Undying", "group": "revival_tools"}`},
		{"infos", `{"name": "Hidden Path", "description": "path", "group": "traveler"}`},
		{"mobs", `{"name": "chicken", "health": 100}`},
		{"mobs", `{"name": "Demon King", "health": 100, "boss": true}`},
		{"locations", `{"name": "forest"}`},
		{"initialPlayer", `{"difficultyCode": 3, "health": 1000, "regenerationRate": 15}`},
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

func info(name string) *model.Info { return model.NewInfo(name, "", "traveler") }

func group(name string) *string { return &name }

func TestInfosReduceHealthLoss(t *testing.T) {
	p := testCatalog(t).NewPlayer(3)
	if ReducedDamage(p, 30) != 30 {
		t.Fatal("no info, full damage")
	}
	p.Infos = append(p.Infos, info(rules.InfoHiddenPath))
	if ReducedDamage(p, 30) != 15 {
		t.Fatal("Hidden Path halves")
	}
	p.Infos = []*model.Info{info(rules.InfoBanditRumor)}
	if ReducedDamage(p, 30) != 23 { // 22.5 rounds up
		t.Fatalf("Bandit Rumor: %d", ReducedDamage(p, 30))
	}
	p.Infos = append(p.Infos, info(rules.InfoHiddenPath))
	if ReducedDamage(p, 30) != 11 { // 30 x 0.375 = 11.25
		t.Fatal("both together")
	}
}

func TestSafeRestDoublesRegenerationInVillageOnly(t *testing.T) {
	p := testCatalog(t).NewPlayer(3)
	if Regeneration(p, "village") != 15 {
		t.Fatal("no info")
	}
	p.Infos = append(p.Infos, info(rules.InfoSafeRest))
	if Regeneration(p, "village") != 30 || Regeneration(p, "forest") != 15 {
		t.Fatal("Safe Rest works in the village only")
	}
}

func TestEffectsChangeThePlayer(t *testing.T) {
	cat := testCatalog(t)
	p := cat.NewPlayer(3)
	p.Name = "Hero"
	r := rand.New(rand.NewPCG(5, 0))
	var out bytes.Buffer
	apply := func(effect model.EventEffect) {
		t.Helper()
		if err := Apply(effect, p, cat, r, &out); err != nil {
			t.Fatal(err)
		}
	}

	apply(model.EventEffect{Name: model.EffectLoseHealth, Value: 300})
	if p.Health != 700 {
		t.Fatalf("health %d", p.Health)
	}
	apply(model.EventEffect{Name: model.EffectHeal, Value: 150})
	apply(model.EventEffect{Name: model.EffectHeal, Value: 5000})
	if p.Health != 1000 {
		t.Fatal("heal respects maxHealth")
	}
	apply(model.EventEffect{Name: model.EffectLoseHealth, Value: 150})
	apply(model.EventEffect{Name: model.EffectGainItem, Value: 3, Group: group("treasure")})
	if p.LootCount() != 3 || len(p.Items) != 1 {
		t.Fatalf("items %v", p.Items)
	}
	apply(model.EventEffect{Name: model.EffectGainItem, Value: 1, Group: group("revival_tools")})
	if p.Items[1].Name != "Totem Of Undying" {
		t.Fatalf("gain_item uses the group: %v", p.Items)
	}
	apply(model.EventEffect{Name: model.EffectGainInfo, Value: 1, Group: group("traveler")})
	if !p.Knows("Hidden Path") {
		t.Fatal("info learned")
	}
	apply(model.EventEffect{Name: model.EffectGainInfo, Value: 1, Group: group("traveler")})
	if len(p.Infos) != 1 || p.Infos[0].Count != 1 {
		t.Fatal("infos do not stack")
	}
	apply(model.EventEffect{Name: model.EffectLoseHealth, Value: -5})
	apply(model.EventEffect{Name: model.EffectHeal, Value: -5})
	if p.Health != 850 {
		t.Fatalf("negative values change nothing: %d", p.Health)
	}
	for range 5 {
		apply(model.EventEffect{Name: model.EffectGainWeapon, Value: 1})
	}
	// only the DiamondSword is lootable, and it replaces the Hand
	if len(p.Weapons) != 1 || p.Primary.Name != "DiamondSword" || p.Primary.Count != 5 {
		t.Fatalf("weapons %v", p.Weapons)
	}
	apply(model.EventEffect{Name: model.EffectGainEnchantment, Value: 2})
	if p.Enchantments[0].Count != 2 {
		t.Fatal("enchantments stack")
	}

	text := out.String()
	for _, want := range []string{
		"Hero loses 300 health.", "Hero recovers 150 health.\nHero recovers 150 health.",
		"Hero finds: Gold Coin", "Hero learns: Hidden Path - path", "Hero has heard it all before.",
		"Hero loses 150 health.",
		"Hero loses 0 health.", "Hero recovers 0 health.",
		"Hero finds a weapon: DiamondSword. Primary weapon: DiamondSword",
		"Hero gains an enchantment: Fire x2",
	} {
		if !strings.Contains(text, want) {
			t.Errorf("missing %q in\n%s", want, text)
		}
	}
}

func TestReducedLossIsReported(t *testing.T) {
	cat := testCatalog(t)
	p := cat.NewPlayer(3)
	p.Name = "Hero"
	p.Infos = append(p.Infos, info(rules.InfoHiddenPath))
	var out bytes.Buffer
	if err := Apply(model.EventEffect{Name: model.EffectLoseHealth, Value: 10}, p, cat, rand.New(rand.NewPCG(5, 0)), &out); err != nil {
		t.Fatal(err)
	}
	if out.String() != "Hero knows the area and loses only 5 health instead of 10.\n" {
		t.Fatalf("got %q", out.String())
	}
}

func TestUnknownEffectIsAnError(t *testing.T) {
	cat := testCatalog(t)
	err := Apply(model.EventEffect{Name: "teleport"}, cat.NewPlayer(3), cat, rand.New(rand.NewPCG(1, 0)), &bytes.Buffer{})
	if err == nil || err.Error() != "Unknown effect 'teleport'" {
		t.Fatalf("got %v", err)
	}
}
