// Package catalog loads the game data (the JSON files in resources/data),
// validates it and hands out copies of the templates.
package catalog

// Copies the game data for the build tag "embedded" (see embedded.go).
//go:generate go run ../tools/copydata ../../resources/data embedded_data

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path"
	"path/filepath"
	"sort"
	"strings"

	"life-game/internal/model"
	"life-game/internal/rules"
)

// Folders are the sub folders of the data folder, in loading order.
var Folders = []string{
	"mobs", "weapons", "enchantments", "items", "infos", "locations", "events", "initialPlayer",
}

// DataError lists all problems found by the validation.
type DataError struct {
	Problems []string
}

func (e *DataError) Error() string {
	return "Invalid game data:\n  - " + strings.Join(e.Problems, "\n  - ")
}

// ErrDataFolderNotFound is returned when no data folder can be found.
var ErrDataFolderNotFound = errors.New("Data folder not found")

// Data is the raw content of all JSON files, before references are checked.
type Data struct {
	Mobs         []*model.Mob
	Weapons      []*model.Weapon
	Enchantments []*model.Enchantment
	Items        []*model.Item
	Infos        []*model.Info
	Locations    []*model.Location
	Events       []*model.Event
	Players      []*model.Player
}

// AddFile parses one JSON file of the given sub folder. The path is only
// used in error messages.
func (d *Data) AddFile(folder, path string, contents []byte) error {
	switch folder {
	case "mobs":
		mob := &model.Mob{}
		if err := decodeStrict(path, contents, mob); err != nil {
			return err
		}
		mob.MaxHealth = mob.Health
		d.Mobs = append(d.Mobs, mob)
	case "weapons":
		weapon := &model.Weapon{Stack: model.Stack{Count: 1}, Lootable: true}
		if err := decodeStrict(path, contents, weapon); err != nil {
			return err
		}
		weapon.MaxDurability = weapon.Durability
		d.Weapons = append(d.Weapons, weapon)
	case "enchantments":
		enchantment := &model.Enchantment{Stack: model.Stack{Count: 1}}
		if err := decodeStrict(path, contents, enchantment); err != nil {
			return err
		}
		d.Enchantments = append(d.Enchantments, enchantment)
	case "items":
		item := &model.Item{Stack: model.Stack{Count: 1}}
		if err := decodeStrict(path, contents, item); err != nil {
			return err
		}
		d.Items = append(d.Items, item)
	case "infos":
		info := &model.Info{Stack: model.Stack{Count: 1}}
		if err := decodeStrict(path, contents, info); err != nil {
			return err
		}
		d.Infos = append(d.Infos, info)
	case "locations":
		location := &model.Location{}
		if err := decodeStrict(path, contents, location); err != nil {
			return err
		}
		d.Locations = append(d.Locations, location)
	case "events":
		event := &model.Event{}
		if err := decodeStrict(path, contents, event); err != nil {
			return err
		}
		d.Events = append(d.Events, event)
	case "initialPlayer":
		player := &model.Player{EnemyDamageMultiplier: 1.0}
		if err := decodeStrict(path, contents, player); err != nil {
			return err
		}
		d.Players = append(d.Players, player)
	default:
		return fmt.Errorf("unknown data folder %q", folder)
	}
	return nil
}

// ReadFS reads every *.json file of the sub folders of fsys, sorted by file
// name. label is the folder name shown in error messages.
func ReadFS(fsys fs.FS, label string) (*Data, error) {
	data := &Data{}
	for _, folder := range Folders {
		entries, err := fs.ReadDir(fsys, folder)
		if err != nil {
			return nil, fmt.Errorf("%w: %s", ErrDataFolderNotFound, filepath.Join(label, folder))
		}
		names := make([]string, 0, len(entries))
		for _, entry := range entries {
			if !entry.IsDir() && strings.HasSuffix(entry.Name(), ".json") {
				names = append(names, entry.Name())
			}
		}
		sort.Strings(names)
		for _, name := range names {
			display := filepath.Join(label, folder, name)
			contents, err := fs.ReadFile(fsys, path.Join(folder, name))
			if err != nil {
				return nil, fmt.Errorf("Cannot read %s: %w", display, err)
			}
			if err := data.AddFile(folder, display, contents); err != nil {
				return nil, err
			}
		}
	}
	return data, nil
}

// Load loads and validates the data folder dir.
func Load(dir string) (*Catalog, error) {
	info, err := os.Stat(dir)
	if err != nil || !info.IsDir() {
		return nil, fmt.Errorf("%w: %s", ErrDataFolderNotFound, dir)
	}
	data, err := ReadFS(os.DirFS(dir), dir)
	if err != nil {
		return nil, err
	}
	return New(data)
}

// DefaultDataDirs are the folders tried when no --data is given, in this
// order: ./resources/data, resources/data next to the binary,
// ./go/resources/data (start from the repository root), then resources/data
// in every folder above the binary.
func DefaultDataDirs() []string {
	dirs := []string{filepath.Join("resources", "data")}
	var above []string
	if exe, err := os.Executable(); err == nil {
		dir := filepath.Dir(exe)
		dirs = append(dirs, filepath.Join(dir, "resources", "data"))
		for parent := filepath.Dir(dir); parent != dir; parent = filepath.Dir(dir) {
			dir = parent
			above = append(above, filepath.Join(dir, "resources", "data"))
		}
	}
	dirs = append(dirs, filepath.Join("go", "resources", "data"))
	return append(dirs, above...)
}

// FindDataDir returns the first existing folder of DefaultDataDirs.
func FindDataDir() (string, bool) {
	for _, dir := range DefaultDataDirs() {
		if info, err := os.Stat(dir); err == nil && info.IsDir() {
			return dir, true
		}
	}
	return "", false
}

// LoadDefault loads the catalog from dir if it is not empty, else from the
// first default folder that exists. When the binary was built with the tag
// "embedded", the data compiled into the binary is used if no folder is
// found.
func LoadDefault(dir string) (*Catalog, error) {
	if dir != "" {
		return Load(dir)
	}
	if found, ok := FindDataDir(); ok {
		return Load(found)
	}
	if embeddedData != nil {
		return Embedded()
	}
	return nil, fmt.Errorf("%w: tried ./resources/data, resources/data next to the binary, "+
		"./go/resources/data and the folders above the binary (use --data DIR)", ErrDataFolderNotFound)
}

// HasEmbedded reports whether the binary contains the game data.
func HasEmbedded() bool { return embeddedData != nil }

// Embedded loads the catalog from the data compiled into the binary.
func Embedded() (*Catalog, error) {
	if embeddedData == nil {
		return nil, fmt.Errorf("%w: built without the tag \"embedded\"", ErrDataFolderNotFound)
	}
	data, err := ReadFS(embeddedData, "<embedded>")
	if err != nil {
		return nil, err
	}
	return New(data)
}

// Catalog holds all entities, checked and resolved. Lookups return copies,
// so the game never changes the templates.
type Catalog struct {
	weapons      []*model.Weapon
	enchantments []*model.Enchantment
	items        []*model.Item
	infos        []*model.Info
	locations    []*model.Location
	events       []*model.Event
	mobs         []*model.Mob
	players      []*model.Player
	boss         *model.Mob
	fallback     *model.Weapon
}

// New checks the references between the files and resolves names. All
// problems are collected and reported in one *DataError.
func New(data *Data) (*Catalog, error) {
	var errs []string
	add := func(format string, args ...any) { errs = append(errs, fmt.Sprintf(format, args...)) }

	fallback, hasFallback := model.FindByName(data.Weapons, rules.FallbackWeapon)
	if !hasFallback {
		add("weapon '%s' (fallback) is missing", rules.FallbackWeapon)
	}
	if len(data.Players) == 0 {
		add("no difficulty in initialPlayer/")
	}
	checkUnique(add, "weapon", names(data.Weapons, func(w *model.Weapon) string { return w.Name }))
	checkUnique(add, "enchantment", names(data.Enchantments, func(e *model.Enchantment) string { return e.Name }))
	checkUnique(add, "item", names(data.Items, func(i *model.Item) string { return i.Name }))
	checkUnique(add, "info", names(data.Infos, func(i *model.Info) string { return i.Name }))
	checkUnique(add, "mob", names(data.Mobs, func(m *model.Mob) string { return m.Name }))
	checkUnique(add, "location", names(data.Locations, func(l *model.Location) string { return l.Name }))
	checkUnique(add, "event", names(data.Events, func(e *model.Event) string { return e.Name }))
	checkDifficulties(add, data.Players)
	for _, weapon := range data.Weapons {
		if weapon.Damage < 0 || weapon.CoolDown <= 0 {
			add("weapon '%s' needs damage >= 0 and coolDown > 0", weapon.Name)
		}
		if !weapon.IsUnbreakable() && weapon.Durability <= 0 {
			add("weapon '%s' needs durability > 0 or -1 (unbreakable)", weapon.Name)
		}
	}
	for _, enchantment := range data.Enchantments {
		if enchantment.Change == nil {
			add("enchantment '%s' has no change", enchantment.Name)
		}
	}
	bosses := 0
	var boss *model.Mob
	for _, mob := range data.Mobs {
		if mob.Health <= 0 || mob.RegenerationRate < 0 {
			add("mob '%s' needs health > 0 and regenerationRate >= 0", mob.Name)
		}
		if mob.Boss {
			bosses++
			if boss == nil {
				boss = mob
			}
		}
	}
	if bosses != 1 {
		add("expected exactly one mob with \"boss\": true, found %d", bosses)
	}
	if len(data.Mobs)-bosses < 1 {
		add("no regular mob in mobs/")
	}
	if len(data.Locations) == 0 {
		add("no location in locations/")
	}
	for _, event := range data.Events {
		switch {
		case event.Effect == nil:
			add("event '%s' has no effect", event.Name)
		case !model.IsKnownEffect(event.Effect.Name):
			add("event '%s' has unknown effect '%s', known: [%s]",
				event.Name, event.Effect.Name, strings.Join(model.KnownEffects, ", "))
		default:
			checkEffect(add, event, data)
		}
	}
	eventNames := map[string]bool{}
	for _, event := range data.Events {
		eventNames[event.Name] = true
	}
	for _, location := range data.Locations {
		for _, name := range location.PossibleEvents {
			if !eventNames[name] {
				add("location '%s' uses unknown event '%s'", location.Name, name)
			}
		}
	}
	for _, mob := range data.Mobs {
		owner := fmt.Sprintf("mob '%s'", mob.Name)
		mob.Weapons = resolve(add, owner, "weapon", mob.WeaponNames, data.Weapons)
		mob.Enchantments = resolve(add, owner, "enchantment", mob.EnchantmentNames, data.Enchantments)
	}
	for _, player := range data.Players {
		owner := fmt.Sprintf("difficulty %d", player.DifficultyCode)
		player.Weapons = resolve(add, owner, "weapon", player.WeaponNames, data.Weapons)
		player.Enchantments = resolve(add, owner, "enchantment", player.EnchantmentNames, data.Enchantments)
		player.Items = resolve(add, owner, "item", player.ItemNames, data.Items)
		player.Infos = resolve(add, owner, "info", player.InfoNames, data.Infos)
		if hasFallback {
			player.Init(fallback)
		}
	}
	if len(errs) > 0 {
		return nil, &DataError{Problems: errs}
	}
	return &Catalog{
		weapons:      data.Weapons,
		enchantments: data.Enchantments,
		items:        data.Items,
		infos:        data.Infos,
		locations:    data.Locations,
		events:       data.Events,
		mobs:         data.Mobs,
		players:      data.Players,
		boss:         boss,
		fallback:     fallback,
	}, nil
}

func names[T any](list []T, name func(T) string) []string {
	result := make([]string, len(list))
	for i, entry := range list {
		result[i] = name(entry)
	}
	return result
}

// checkUnique reports names that are blank or used twice.
func checkUnique(add func(string, ...any), kind string, names []string) {
	seen := map[string]bool{}
	for _, name := range names {
		switch {
		case strings.TrimSpace(name) == "":
			add("%s without name", kind)
		case seen[name]:
			add("%s '%s' exists twice", kind, name)
		default:
			seen[name] = true
		}
	}
}

// checkDifficulties checks codes and numbers of the difficulties.
func checkDifficulties(add func(string, ...any), players []*model.Player) {
	codes := map[int]bool{}
	for _, player := range players {
		code := player.DifficultyCode
		if codes[code] {
			add("difficulty code %d is used twice", code)
		}
		codes[code] = true
		if player.Health <= 0 {
			add("difficulty %d needs health > 0", code)
		}
		if player.RegenerationRate < 0 || player.EnemyDamageMultiplier < 0 {
			add("difficulty %d has a negative regenerationRate or enemyDamageMultiplier", code)
		}
		if player.Respawns != nil && *player.Respawns < 0 {
			add("difficulty %d has negative respawns", code)
		}
	}
	if len(players) > 0 && !codes[rules.DefaultDifficulty] {
		add("default difficulty %d is missing", rules.DefaultDifficulty)
	}
}

// checkEffect checks the value and the group filter of a known effect.
func checkEffect(add func(string, ...any), event *model.Event, data *Data) {
	effect := event.Effect
	if effect.Value < 0 {
		add("event '%s' has a negative effect value", event.Name)
	}
	if effect.Group == nil {
		return
	}
	found := true
	switch effect.Name {
	case model.EffectGainItem:
		found = false
		for _, item := range data.Items {
			found = found || item.Group == *effect.Group
		}
	case model.EffectGainInfo:
		found = false
		for _, info := range data.Infos {
			found = found || info.Group == *effect.Group
		}
	}
	if !found {
		add("event '%s' uses group '%s', but nothing has this group", event.Name, *effect.Group)
	}
}

// resolve turns names into stacked copies; unknown names are reported.
func resolve[T interface {
	model.Stackable
	Clone() T
}](add func(string, ...any), owner, kind string, names []string, known []T) []T {
	var result []T
	for _, name := range names {
		entry, ok := model.FindByName(known, name)
		if !ok {
			add("%s uses unknown %s '%s'", owner, kind, name)
			continue
		}
		result, _ = model.AddOrStack(result, entry.Clone())
	}
	return result
}

// FallbackWeapon returns a copy of the fallback weapon ("Hand").
func (c *Catalog) FallbackWeapon() *model.Weapon { return c.fallback.Clone() }

// Weapon returns a copy of the weapon with the given name, or nil.
func (c *Catalog) Weapon(name string) *model.Weapon {
	if weapon, ok := model.FindByName(c.weapons, name); ok {
		return weapon.Clone()
	}
	return nil
}

// Event returns the event with the given name, or nil.
func (c *Catalog) Event(name string) *model.Event {
	for _, event := range c.events {
		if event.Name == name {
			return event
		}
	}
	return nil
}

// NewPlayer returns a new level 1 player for the difficulty code, or nil
// if the code is unknown.
func (c *Catalog) NewPlayer(difficultyCode int) *model.Player {
	for _, template := range c.players {
		if template.DifficultyCode == difficultyCode {
			return template.Clone()
		}
	}
	return nil
}

// Players returns the difficulty templates, sorted by file name.
func (c *Catalog) Players() []*model.Player { return c.players }

// Mobs returns all mob templates including the boss.
func (c *Catalog) Mobs() []*model.Mob { return c.mobs }

// RegularMobs returns the mobs for normal encounters (no boss).
func (c *Catalog) RegularMobs() []*model.Mob {
	var result []*model.Mob
	for _, mob := range c.mobs {
		if !mob.Boss {
			result = append(result, mob)
		}
	}
	return result
}

// Boss returns the boss template (validated to exist exactly once).
func (c *Catalog) Boss() *model.Mob { return c.boss }

// Weapons returns the weapon templates.
func (c *Catalog) Weapons() []*model.Weapon { return c.weapons }

// Enchantments returns the enchantment templates.
func (c *Catalog) Enchantments() []*model.Enchantment { return c.enchantments }

// Items returns the item templates.
func (c *Catalog) Items() []*model.Item { return c.items }

// Infos returns the info templates.
func (c *Catalog) Infos() []*model.Info { return c.infos }

// Locations returns all locations.
func (c *Catalog) Locations() []*model.Location { return c.locations }

// Events returns all events.
func (c *Catalog) Events() []*model.Event { return c.events }
