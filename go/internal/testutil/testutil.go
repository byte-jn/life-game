// Package testutil helps the tests to find the game data.
package testutil

import (
	"os"
	"path/filepath"
	"testing"
)

// DataDir returns the absolute path of resources/data in the module root
// (the folder with go.mod), searched from the working directory of the test
// upwards.
func DataDir(t testing.TB) string {
	t.Helper()
	dir, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	for {
		if _, err := os.Stat(filepath.Join(dir, "go.mod")); err == nil {
			candidate := filepath.Join(dir, "resources", "data")
			if info, err := os.Stat(candidate); err != nil || !info.IsDir() {
				t.Fatalf("%s not found", candidate)
			}
			return candidate
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			t.Fatal("go.mod not found above the working directory")
		}
		dir = parent
	}
}
