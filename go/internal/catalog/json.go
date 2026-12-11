package catalog

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"reflect"
	"sort"
	"strings"
)

// decodeStrict parses one JSON document into target (a pointer to a struct
// whose defaults are already set). Like the Java version, unknown fields are
// errors (field names are case sensitive), a "null" document is an error,
// and null lists stay empty.
func decodeStrict(path string, contents []byte, target any) error {
	var generic any
	if err := decodeOne(contents, &generic); err != nil {
		return jsonError(path, contents, err)
	}
	if generic == nil {
		return fmt.Errorf("Empty JSON (null) in %s", path)
	}
	if err := checkKeys(generic, reflect.TypeOf(target).Elem(), ""); err != nil {
		return fmt.Errorf("Invalid JSON in %s: %w", path, err)
	}
	if err := decodeOne(contents, target); err != nil {
		return jsonError(path, contents, err)
	}
	return nil
}

// decodeOne decodes exactly one JSON value; trailing data is an error.
func decodeOne(contents []byte, target any) error {
	decoder := json.NewDecoder(bytes.NewReader(contents))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(target); err != nil {
		return err
	}
	if _, err := decoder.Token(); err != io.EOF {
		return &json.SyntaxError{Offset: decoder.InputOffset()}
	}
	return nil
}

// jsonError adds the file name and, where known, line and column.
func jsonError(path string, contents []byte, err error) error {
	var offset int64 = -1
	message := err.Error()
	var syntax *json.SyntaxError
	var typeError *json.UnmarshalTypeError
	switch {
	case errors.As(err, &syntax):
		offset = syntax.Offset
		if message == "" {
			message = "unexpected data after the JSON value"
		}
	case errors.As(err, &typeError):
		offset = typeError.Offset
	case errors.Is(err, io.EOF), errors.Is(err, io.ErrUnexpectedEOF):
		offset = int64(len(contents))
		message = "unexpected end of input"
	}
	message = strings.TrimPrefix(message, "json: ")
	if offset < 0 {
		return fmt.Errorf("Invalid JSON in %s: %s", path, message)
	}
	line, column := position(contents, offset)
	return fmt.Errorf("Invalid JSON in %s (line %d, column %d): %s", path, line, column, message)
}

// position turns a byte offset into a 1-based line and column.
func position(contents []byte, offset int64) (int, int) {
	if offset > int64(len(contents)) {
		offset = int64(len(contents))
	}
	before := contents[:offset]
	line := bytes.Count(before, []byte("\n")) + 1
	column := int(offset) - (bytes.LastIndexByte(before, '\n') + 1)
	return line, max(column, 1)
}

// checkKeys reports object keys that are not json tags of the struct type
// (exact spelling, encoding/json itself ignores the case).
func checkKeys(value any, typ reflect.Type, where string) error {
	for typ.Kind() == reflect.Pointer {
		typ = typ.Elem()
	}
	object, ok := value.(map[string]any)
	if !ok || typ.Kind() != reflect.Struct {
		return nil
	}
	fields := jsonFields(typ)
	keys := make([]string, 0, len(object))
	for key := range object {
		keys = append(keys, key)
	}
	sort.Strings(keys)
	for _, key := range keys {
		field, known := fields[key]
		if !known {
			return fmt.Errorf("unknown field %q%s, known fields: %s", key, where, knownList(fields))
		}
		if err := checkKeys(object[key], field, fmt.Sprintf(" in %q", key)); err != nil {
			return err
		}
	}
	return nil
}

// jsonFields maps the json names of a struct (with embedded structs) to
// their types.
func jsonFields(typ reflect.Type) map[string]reflect.Type {
	fields := map[string]reflect.Type{}
	for i := 0; i < typ.NumField(); i++ {
		field := typ.Field(i)
		tag := strings.Split(field.Tag.Get("json"), ",")[0]
		if field.Anonymous && tag == "" {
			for name, inner := range jsonFields(field.Type) {
				fields[name] = inner
			}
			continue
		}
		if !field.IsExported() || tag == "-" {
			continue
		}
		if tag == "" {
			tag = field.Name
		}
		fields[tag] = field.Type
	}
	return fields
}

func knownList(fields map[string]reflect.Type) string {
	names := make([]string, 0, len(fields))
	for name := range fields {
		names = append(names, name)
	}
	sort.Strings(names)
	return strings.Join(names, ", ")
}
