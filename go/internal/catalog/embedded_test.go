//go:build embedded

package catalog

import "testing"

func TestEmbeddedDataLoads(t *testing.T) {
	if !HasEmbedded() {
		t.Fatal("built with the tag embedded")
	}
	catalog, err := Embedded()
	if err != nil {
		t.Fatal(err)
	}
	if catalog.Boss().Name != "Demon King" || len(catalog.Players()) != 5 {
		t.Fatal("embedded data is complete")
	}
}
