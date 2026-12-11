package catalog

import (
	"errors"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"

	"life-game/internal/testutil"
)

type file struct{ folder, json string }

// valid is a small, valid data set.
func valid() []file {
	return []file{
		{"weapons", `{"name": "Hand", "durability": -1, "damage": 2, "coolDown": 0.8, "lootable": false}`},
		{"weapons", `{"name": "Sword", "durability": 100, "damage": 10, "coolDown": 1.2}`},
		{"enchantments", `{"name": "Fire", "description": "hot", "change": {"damageIncrease": 15}}`},
		{"items", `{"name": "Gold Coin", "group": "treasure"}`},
		{"infos", `{"name": "Hidden Path", "group": "traveler"}`},
		{"events", `{"name": "ambush", "description": "Bandits!", "effect": {"name": "lose_health", "value": 10}}`},
		{"locations", `{"name": "forest", "description": "trees", "possibleEvents": ["ambush"]}`},
		{"mobs", `{"name": "zombie", "health": 150, "regenerationRate": 10, "weapon": ["Sword"]}`},
		{"mobs", `{"name": "Demon King", "health": 1400, "weapon": ["Sword"], "boss": true}`},
		{"initialPlayer", `{"difficultySlogan": "Do or die", "difficulty": "normal", "difficultyCode": 3, "health": 1000, "weapon": ["Sword"], "enchantments": ["Fire"], "items": ["Gold Coin"], "infos": ["Hidden Path"]}`},
	}
}

func build(files []file) (*Catalog, error) {
	data := &Data{}
	for i, f := range files {
		if err := data.AddFile(f.folder, f.folder+"/"+string(rune('a'+i))+".json", []byte(f.json)); err != nil {
			return nil, err
		}
	}
	return New(data)
}

func problems(t *testing.T, files []file) []string {
	t.Helper()
	_, err := build(files)
	var dataErr *DataError
	if !errors.As(err, &dataErr) {
		t.Fatalf("expected invalid data, got %v", err)
	}
	return dataErr.Problems
}

func replace(folder, json string) []file {
	files := valid()
	for i := range files {
		if files[i].folder == folder {
			files[i].json = json
			break
		}
	}
	return files
}

func expect(t *testing.T, got, want []string) {
	t.Helper()
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got\n  %s\nwant\n  %s", strings.Join(got, "\n  "), strings.Join(want, "\n  "))
	}
}

func TestValidDataLoadsAndResolves(t *testing.T) {
	catalog, err := build(valid())
	if err != nil {
		t.Fatal(err)
	}
	if len(catalog.RegularMobs()) != 1 || catalog.Boss().Name != "Demon King" {
		t.Fatal("one regular mob and the boss")
	}
	player := catalog.NewPlayer(3)
	if player.Primary.Name != "Sword" || len(player.Enchantments) != 1 || player.LootCount() != 1 || !player.Knows("Hidden Path") {
		t.Fatalf("player not resolved: %+v", player)
	}
	if player.Health != 1000 || player.MaxHealth != 1000 || player.Level != 1 || player.EnemyDamageMultiplier != 1 {
		t.Fatalf("player defaults: %+v", player)
	}
	if catalog.NewPlayer(9) != nil {
		t.Fatal("unknown difficulty")
	}
	if w := catalog.Weapon("Sword"); w == nil || w.Count != 1 || !w.Lootable || w.MaxDurability != 100 {
		t.Fatalf("weapon defaults: %+v", w)
	}
	if catalog.Weapon("Laser") != nil || catalog.Event("flood") != nil || catalog.Event("ambush") == nil {
		t.Fatal("lookups by name")
	}
}

func TestAccessByNameReturnsCopies(t *testing.T) {
	catalog, err := build(valid())
	if err != nil {
		t.Fatal(err)
	}
	catalog.Weapon("Sword").Wear(50)
	player := catalog.NewPlayer(3)
	player.Primary.Wear(50)
	player.Items[0].Increase(3)
	player.Health = 1
	if catalog.Weapon("Sword").Durability != 100 {
		t.Fatal("weapon template changed")
	}
	again := catalog.NewPlayer(3)
	if again.Primary.Durability != 100 || again.LootCount() != 1 || again.Health != 1000 {
		t.Fatal("difficulty template changed")
	}
	mob := catalog.Boss().Spawn(1)
	mob.Weapons[0].Wear(99)
	if catalog.Boss().Weapons[0].Durability != 100 {
		t.Fatal("mob template changed")
	}
}

func TestUnknownJSONFieldIsAnErrorWithFileName(t *testing.T) {
	_, err := build(replace("items", `{"name": "Gold Coin", "groop": "treasure"}`))
	if err == nil || !strings.Contains(err.Error(), `"groop"`) || !strings.Contains(err.Error(), "items/") {
		t.Fatalf("got %v", err)
	}
	_, err = build(replace("enchantments", `{"name": "Fire", "change": {"damageIncrese": 15}}`))
	if err == nil || !strings.Contains(err.Error(), `"damageIncrese" in "change"`) {
		t.Fatalf("nested unknown field: %v", err)
	}
}

func TestFieldNamesAreCaseSensitive(t *testing.T) {
	_, err := build(replace("items", `{"Name": "Gold Coin", "group": "treasure"}`))
	if err == nil || !strings.Contains(err.Error(), `unknown field "Name"`) {
		t.Fatalf("got %v", err)
	}
}

func TestMalformedJSONNamesLine(t *testing.T) {
	_, err := build(replace("locations", "{\n  \"name\": \"forest\",\n  \"description\": oops\n}"))
	if err == nil || !strings.Contains(err.Error(), "Invalid JSON in locations/") || !strings.Contains(err.Error(), "(line 3, column") {
		t.Fatalf("got %v", err)
	}
	_, err = build(replace("locations", `{"name": "forest",`))
	if err == nil || !strings.Contains(err.Error(), "Invalid JSON") {
		t.Fatalf("truncated: %v", err)
	}
	_, err = build(replace("locations", `{"name": "forest"} {}`))
	if err == nil || !strings.Contains(err.Error(), "Invalid JSON") {
		t.Fatalf("trailing data: %v", err)
	}
	_, err = build(replace("mobs", `{"name": "zombie", "health": "many"}`))
	if err == nil || !strings.Contains(err.Error(), "(line 1, column") {
		t.Fatalf("wrong type: %v", err)
	}
}

func TestUnknownEffectIsReported(t *testing.T) {
	got := problems(t, replace("events", `{"name": "ambush", "effect": {"name": "teleport", "value": 1}}`))
	expect(t, got, []string{"event 'ambush' has unknown effect 'teleport', known: " +
		"[lose_health, gain_item, gain_info, gain_weapon, gain_enchantment, heal]"})
}

func TestEventWithoutEffectIsReported(t *testing.T) {
	expect(t, problems(t, replace("events", `{"name": "ambush"}`)), []string{"event 'ambush' has no effect"})
}

func TestUnknownReferencesAreCollected(t *testing.T) {
	files := append(valid(),
		file{"locations", `{"name": "lake", "possibleEvents": ["flood"]}`},
		file{"mobs", `{"name": "ghost", "health": 5, "weapon": ["Laser"], "enchantments": ["Ice"]}`},
		file{"initialPlayer", `{"difficultyCode": 9, "health": 5, "weapon": ["Gun"], "enchantments": ["Ice"], "items": ["Ring"], "infos": ["Map"]}`},
	)
	expect(t, problems(t, files), []string{
		"location 'lake' uses unknown event 'flood'",
		"mob 'ghost' uses unknown weapon 'Laser'",
		"mob 'ghost' uses unknown enchantment 'Ice'",
		"difficulty 9 uses unknown weapon 'Gun'",
		"difficulty 9 uses unknown enchantment 'Ice'",
		"difficulty 9 uses unknown item 'Ring'",
		"difficulty 9 uses unknown info 'Map'",
	})
}

func TestMissingHandBossAndContentAreReported(t *testing.T) {
	var files []file
	for _, f := range valid() {
		switch {
		case f.folder == "locations" || f.folder == "initialPlayer" || strings.Contains(f.json, "Hand"):
		case strings.Contains(f.json, "Demon King"):
			files = append(files, file{"mobs", `{"name": "Demon King", "health": 9, "boss": false}`})
		default:
			files = append(files, f)
		}
	}
	got := problems(t, files)
	expect(t, got, []string{
		"weapon 'Hand' (fallback) is missing",
		"no difficulty in initialPlayer/",
		"expected exactly one mob with \"boss\": true, found 0",
		"no location in locations/",
	})
	message := (&DataError{Problems: got}).Error()
	if !strings.HasPrefix(message, "Invalid game data:\n  - weapon 'Hand'") {
		t.Fatalf("message %q", message)
	}
}

func TestTwoBossesAndNoRegularMobAreReported(t *testing.T) {
	var files []file
	for _, f := range valid() {
		if !strings.Contains(f.json, "zombie") {
			files = append(files, f)
		}
	}
	files = append(files, file{"mobs", `{"name": "Lich", "health": 9, "boss": true}`})
	expect(t, problems(t, files), []string{
		"expected exactly one mob with \"boss\": true, found 2",
		"no regular mob in mobs/",
	})
}

func TestDuplicatesAndBadNumbersAreReported(t *testing.T) {
	files := append(valid(),
		file{"weapons", `{"name": "Sword", "durability": 0, "damage": -1, "coolDown": 0}`},
		file{"enchantments", `{"name": "Ice"}`},
		file{"items", `{"name": " "}`},
		file{"mobs", `{"name": "zombie", "health": 0, "regenerationRate": -1}`},
		file{"events", `{"name": "ambush", "effect": {"name": "heal", "value": -3}}`},
		file{"events", `{"name": "rumor", "effect": {"name": "gain_info", "value": 1, "group": "gossip"}}`},
		file{"initialPlayer", `{"difficultyCode": 3, "health": 0, "regenerationRate": -1, "respawns": -2}`},
	)
	expect(t, problems(t, files), []string{
		"weapon 'Sword' exists twice",
		"item without name",
		"mob 'zombie' exists twice",
		"event 'ambush' exists twice",
		"difficulty code 3 is used twice",
		"difficulty 3 needs health > 0",
		"difficulty 3 has a negative regenerationRate or enemyDamageMultiplier",
		"difficulty 3 has negative respawns",
		"weapon 'Sword' needs damage >= 0 and coolDown > 0",
		"weapon 'Sword' needs durability > 0 or -1 (unbreakable)",
		"enchantment 'Ice' has no change",
		"mob 'zombie' needs health > 0 and regenerationRate >= 0",
		"event 'ambush' has a negative effect value",
		"event 'rumor' uses group 'gossip', but nothing has this group",
	})
}

func TestDefaultDifficultyMustExist(t *testing.T) {
	got := problems(t, replace("initialPlayer", `{"difficultyCode": 2, "health": 100, "weapon": ["Sword"]}`))
	expect(t, got, []string{"default difficulty 3 is missing"})
}

func TestNullListsAreEmptyAndNullFilesAreErrors(t *testing.T) {
	catalog, err := build(replace("locations", `{"name": "forest", "possibleEvents": null}`))
	if err != nil {
		t.Fatal(err)
	}
	if len(catalog.Locations()[0].PossibleEvents) != 0 {
		t.Fatal("null list is an empty list")
	}
	err = (&Data{}).AddFile("mobs", "mobs/zombie.json", []byte("null"))
	if err == nil || err.Error() != "Empty JSON (null) in mobs/zombie.json" {
		t.Fatalf("got %v", err)
	}
}

func TestAllJSONFilesLoadAndValidate(t *testing.T) {
	dir := testutil.DataDir(t)
	data, err := ReadFS(os.DirFS(dir), dir)
	if err != nil {
		t.Fatal(err)
	}
	counts := map[string]int{
		"mobs": len(data.Mobs), "weapons": len(data.Weapons), "enchantments": len(data.Enchantments),
		"items": len(data.Items), "infos": len(data.Infos), "locations": len(data.Locations),
		"events": len(data.Events), "initialPlayer": len(data.Players),
	}
	for _, folder := range Folders {
		files, _ := filepath.Glob(filepath.Join(dir, folder, "*.json"))
		if counts[folder] != len(files) || len(files) == 0 {
			t.Errorf("%s: loaded %d of %d files", folder, counts[folder], len(files))
		}
	}
	catalog, err := Load(dir)
	if err != nil {
		t.Fatal(err)
	}
	if catalog.Boss().Name != "Demon King" {
		t.Fatalf("boss %s", catalog.Boss().Name)
	}
	var codes []int
	for _, template := range catalog.Players() {
		codes = append(codes, template.DifficultyCode)
		player := catalog.NewPlayer(template.DifficultyCode)
		if player.Health != player.MaxHealth || len(player.Weapons) == 0 {
			t.Errorf("difficulty %d not ready", template.DifficultyCode)
		}
	}
	if !reflect.DeepEqual(codes, []int{1, 2, 3, 4, 5}) {
		t.Fatalf("files are read sorted by name: %v", codes)
	}
	if weapon := catalog.Weapon("Hand"); weapon == nil || weapon.Lootable || !weapon.IsUnbreakable() {
		t.Fatalf("Hand: %+v", weapon)
	}
	if zombie := catalog.Mobs()[len(catalog.Mobs())-1]; zombie.MaxHealth != zombie.Health {
		t.Fatal("mob maxHealth is derived from health")
	}
}

func copyData(t *testing.T) string {
	t.Helper()
	source := testutil.DataDir(t)
	target := t.TempDir()
	for _, folder := range Folders {
		if err := os.MkdirAll(filepath.Join(target, folder), 0o755); err != nil {
			t.Fatal(err)
		}
		files, _ := filepath.Glob(filepath.Join(source, folder, "*.json"))
		for _, path := range files {
			contents, err := os.ReadFile(path)
			if err != nil {
				t.Fatal(err)
			}
			if err := os.WriteFile(filepath.Join(target, folder, filepath.Base(path)), contents, 0o644); err != nil {
				t.Fatal(err)
			}
		}
	}
	return target
}

func TestBrokenCopyOfTheDataIsReported(t *testing.T) {
	dir := copyData(t)
	zombie := filepath.Join(dir, "mobs", "zombie.json")
	contents, _ := os.ReadFile(zombie)
	broken := strings.Replace(string(contents), `"regenerationRate"`, `"regenRate"`, 1)
	if err := os.WriteFile(zombie, []byte(broken), 0o644); err != nil {
		t.Fatal(err)
	}
	_, err := Load(dir)
	if err == nil || !strings.Contains(err.Error(), "zombie.json") || !strings.Contains(err.Error(), `"regenRate"`) {
		t.Fatalf("got %v", err)
	}

	dir = copyData(t)
	if err := os.WriteFile(filepath.Join(dir, "locations", "swamp.json"),
		[]byte(`{"name": "swamp", "possibleEvents": ["sink"]}`), 0o644); err != nil {
		t.Fatal(err)
	}
	_, err = Load(dir)
	if err == nil || !strings.Contains(err.Error(), "location 'swamp' uses unknown event 'sink'") {
		t.Fatalf("got %v", err)
	}
}

func TestMissingFolderIsReported(t *testing.T) {
	_, err := Load(filepath.Join(t.TempDir(), "nothing"))
	if !errors.Is(err, ErrDataFolderNotFound) {
		t.Fatalf("got %v", err)
	}
	dir := copyData(t)
	if err := os.RemoveAll(filepath.Join(dir, "events")); err != nil {
		t.Fatal(err)
	}
	_, err = Load(dir)
	if !errors.Is(err, ErrDataFolderNotFound) || !strings.Contains(err.Error(), "events") {
		t.Fatalf("got %v", err)
	}
}

func TestLoadDefaultUsesDataOption(t *testing.T) {
	catalog, err := LoadDefault(testutil.DataDir(t))
	if err != nil || catalog.Boss() == nil {
		t.Fatalf("got %v", err)
	}
	exe, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	dirs := DefaultDataDirs()
	if len(dirs) < 3 || dirs[0] != filepath.Join("resources", "data") ||
		dirs[1] != filepath.Join(filepath.Dir(exe), "resources", "data") ||
		dirs[2] != filepath.Join("go", "resources", "data") {
		t.Fatalf("search order %v", dirs)
	}
}
