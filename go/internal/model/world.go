package model

// Effect names the game understands, in the order of the Java version.
const (
	EffectLoseHealth      = "lose_health"
	EffectGainItem        = "gain_item"
	EffectGainInfo        = "gain_info"
	EffectGainWeapon      = "gain_weapon"
	EffectGainEnchantment = "gain_enchantment"
	EffectHeal            = "heal"
)

// KnownEffects lists all effect names; anything else fails validation.
var KnownEffects = []string{
	EffectLoseHealth, EffectGainItem, EffectGainInfo,
	EffectGainWeapon, EffectGainEnchantment, EffectHeal,
}

// IsKnownEffect reports whether the game understands the effect name.
func IsKnownEffect(name string) bool {
	for _, known := range KnownEffects {
		if known == name {
			return true
		}
	}
	return false
}

// EventEffect is the effect of an event as written in the event JSON:
// {name, value, group}.
type EventEffect struct {
	Name  string `json:"name"`
	Value int    `json:"value"`
	// Group filters gain_item / gain_info; nil means any group.
	Group *string `json:"group"`
}

// Times is how often a "gain" effect is applied: value, at least once.
func (e EventEffect) Times() int {
	return max(1, e.Value)
}

// InGroup reports whether an entry of the group matches the filter.
func (e EventEffect) InGroup(group string) bool {
	return e.Group == nil || *e.Group == group
}

// Event is something that can happen at a location.
type Event struct {
	Name        string `json:"name"`
	Description string `json:"description"`
	// Effect is nil if missing in the JSON (reported by the validation).
	Effect *EventEffect `json:"effect"`
}

// Location is a place the hero can visit.
type Location struct {
	Name           string   `json:"name"`
	Description    string   `json:"description"`
	PossibleEvents []string `json:"possibleEvents"`
}
