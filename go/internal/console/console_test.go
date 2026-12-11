package console

import (
	"bytes"
	"io"
	"strings"
	"testing"
)

func TestReadIntAsksAgainOnInvalidInput(t *testing.T) {
	c := New(strings.NewReader("abc\n99999999999\n 4 \n"))
	var out bytes.Buffer
	number, ok := c.ReadInt("Number?", &out)
	if !ok || number != 4 {
		t.Fatalf("got %d %v", number, ok)
	}
	if out.String() != "Number?\nPlease enter a number:\nPlease enter a number:\n" {
		t.Fatalf("got %q", out.String())
	}
}

func TestEOFReturnsNotOK(t *testing.T) {
	c := New(strings.NewReader("x\n"))
	if _, ok := c.ReadInt("", io.Discard); ok || !c.IsEOF() {
		t.Fatal("EOF after the invalid line")
	}
	var out bytes.Buffer
	if _, ok := c.ReadLine("Name?", &out); ok || out.String() != "Name?\n" {
		t.Fatal("still EOF, the prompt is printed")
	}
	if _, ok := Empty().ReadLine("", io.Discard); ok {
		t.Fatal("empty console")
	}
}

func TestReadLineTrimsAndReadsLastLineWithoutNewline(t *testing.T) {
	c := New(strings.NewReader("  Alice  \r\nBob"))
	if line, ok := c.ReadLine("", io.Discard); !ok || line != "Alice" {
		t.Fatalf("got %q", line)
	}
	if line, ok := c.ReadLine("", io.Discard); !ok || line != "Bob" {
		t.Fatalf("got %q", line)
	}
	if _, ok := c.ReadLine("", io.Discard); ok {
		t.Fatal("EOF")
	}
}
