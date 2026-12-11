// Package model holds the game entities: weapons, enchantments, items,
// infos, events, locations, mobs and the player.
package model

import (
	"fmt"
	"strings"
)

// Stack is the name and count shared by everything the player can own
// several of. It is embedded in Item, Info, Enchantment and Weapon.
type Stack struct {
	Name  string `json:"name"`
	Count int    `json:"count"`
}

// StackName returns the name used for stacking and lookups.
func (s *Stack) StackName() string { return s.Name }

// StackCount returns the current count.
func (s *Stack) StackCount() int { return s.Count }

// Increase raises the count by amount (negative amounts are ignored).
func (s *Stack) Increase(amount int) {
	if amount > 0 {
		s.Count += amount
	}
}

// Decrease lowers the count, never below zero.
func (s *Stack) Decrease(amount int) {
	if amount > 0 {
		s.Count -= amount
	}
	if s.Count < 0 {
		s.Count = 0
	}
}

// IsEmpty reports whether nothing is left.
func (s *Stack) IsEmpty() bool { return s.Count <= 0 }

// Label is "name" or "name xN" for more than one.
func (s *Stack) Label() string {
	if s.Count == 1 {
		return s.Name
	}
	return fmt.Sprintf("%s x%d", s.Name, s.Count)
}

// Stackable is implemented by *Item, *Info, *Enchantment and *Weapon.
type Stackable interface {
	StackName() string
	StackCount() int
	Increase(amount int)
}

// FindByName returns the first entry with the given name.
func FindByName[T Stackable](list []T, name string) (T, bool) {
	for _, entry := range list {
		if entry.StackName() == name {
			return entry, true
		}
	}
	var zero T
	return zero, false
}

// ContainsName reports whether the list holds an entry with the name.
func ContainsName[T Stackable](list []T, name string) bool {
	_, ok := FindByName(list, name)
	return ok
}

// AddOrStack adds the entry to the list or, if an entry with the same name
// exists, increases its count. It returns the new list and the entry that
// now holds the stack.
func AddOrStack[T Stackable](list []T, entry T) ([]T, T) {
	if owned, ok := FindByName(list, entry.StackName()); ok {
		owned.Increase(entry.StackCount())
		return list, owned
	}
	return append(list, entry), entry
}

// Remove removes the first occurrence of entry (by identity).
func Remove[T comparable](list []T, entry T) []T {
	for i, candidate := range list {
		if candidate == entry {
			return append(list[:i:i], list[i+1:]...)
		}
	}
	return list
}

// ListOrNone joins the entries with ", ", or returns "-" for an empty list.
func ListOrNone[T fmt.Stringer](list []T) string {
	if len(list) == 0 {
		return "-"
	}
	parts := make([]string, len(list))
	for i, entry := range list {
		parts[i] = entry.String()
	}
	return strings.Join(parts, ", ")
}

// CloneAll returns copies of all entries.
func CloneAll[T interface{ Clone() T }](list []T) []T {
	if list == nil {
		return nil
	}
	result := make([]T, len(list))
	for i, entry := range list {
		result[i] = entry.Clone()
	}
	return result
}
