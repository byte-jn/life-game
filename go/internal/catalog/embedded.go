//go:build embedded

package catalog

import (
	"embed"
	"io/fs"
)

//go:embed all:embedded_data
var embeddedFiles embed.FS

// embeddedData holds the JSON files copied by "go generate" (build tag
// "embedded").
var embeddedData = mustSub(embeddedFiles, "embedded_data")

func mustSub(fsys fs.FS, dir string) fs.FS {
	sub, err := fs.Sub(fsys, dir)
	if err != nil {
		panic(err)
	}
	return sub
}
