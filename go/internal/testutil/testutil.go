// Package testutil helps the tests to find the shared game data.
package testutil

import (
	"os"
	"path/filepath"
	"testing"
)

// DataDir returns the absolute path of java/resources/data, searched from
// the working directory of the test upwards.
func DataDir(t testing.TB) string {
	t.Helper()
	dir, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	for {
		candidate := filepath.Join(dir, "java", "resources", "data")
		if info, err := os.Stat(candidate); err == nil && info.IsDir() {
			return candidate
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			t.Fatal("java/resources/data not found above the working directory")
		}
		dir = parent
	}
}
