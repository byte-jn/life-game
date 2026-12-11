//go:build !embedded

package catalog

import "io/fs"

// embeddedData is nil without the build tag "embedded".
var embeddedData fs.FS
