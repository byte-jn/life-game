package main

import (
	"bytes"
	"strings"
	"testing"

	"life-game/internal/testutil"
)

func TestDefaults(t *testing.T) {
	options, err := parse(nil)
	if err != nil {
		t.Fatal(err)
	}
	g := options.game
	if g.Seed != nil || g.DelayMs != 300 || g.Difficulty != nil || g.Name != "" || g.MaxTurns != 0 || options.data != "" || options.help {
		t.Fatalf("got %+v", options)
	}
}

func TestAllOptions(t *testing.T) {
	options, err := parse([]string{"--seed", "-7", "--delay", "0", "--difficulty", "4", "--name", "Max",
		"--max-turns", "99", "--data", "somewhere"})
	if err != nil {
		t.Fatal(err)
	}
	g := options.game
	if *g.Seed != -7 || g.DelayMs != 0 || *g.Difficulty != 4 || g.Name != "Max" || g.MaxTurns != 99 || options.data != "somewhere" {
		t.Fatalf("got %+v", options)
	}
}

func TestHelp(t *testing.T) {
	for _, args := range [][]string{{"--seed", "1", "--help"}, {"-h"}, {"--help", "--fast"}} {
		options, err := parse(args)
		if err != nil || !options.help {
			t.Fatalf("%v: %+v %v", args, options, err)
		}
	}
	var out, errOut bytes.Buffer
	if code := run([]string{"--help"}, strings.NewReader(""), &out, &errOut); code != 0 {
		t.Fatalf("exit code %d", code)
	}
	if !strings.HasPrefix(out.String(), "Usage: life-game [options]") || !strings.Contains(out.String(), "--data DIR") {
		t.Fatal(out.String())
	}
}

func TestInvalidOptions(t *testing.T) {
	cases := map[string][]string{
		"--seed needs a value":                                {"--seed"},
		"--seed expects a number, got 'x'":                    {"--seed", "x"},
		"--delay must be at least 0":                          {"--delay", "-5"},
		"Unknown option --fast":                               {"--fast"},
		"--difficulty is too large: 4294967299":               {"--difficulty", "4294967299"},
		"--max-turns is too large: 4294967296":                {"--max-turns", "4294967296"},
		"--difficulty must be at least 1":                     {"--difficulty", "0"},
		"--max-turns must be at least 0":                      {"--max-turns", "-1"},
		"--name needs a value":                                {"--name", "--delay", "0"},
		"--data needs a value":                                {"--data"},
		"--seed expects a number, got '99999999999999999999'": {"--seed", "99999999999999999999"},
	}
	for want, args := range cases {
		_, err := parse(args)
		if err == nil || err.Error() != want {
			t.Errorf("%v: got %v, want %q", args, err, want)
		}
	}
	var out, errOut bytes.Buffer
	if code := run([]string{"--fast"}, strings.NewReader(""), &out, &errOut); code != 1 {
		t.Fatalf("exit code %d", code)
	}
	if errOut.String() != "Error: Unknown option --fast\nUse --help for the list of options.\n" || out.Len() != 0 {
		t.Fatalf("stderr %q", errOut.String())
	}
}

func TestRunPlaysAGame(t *testing.T) {
	data := testutil.DataDir(t)
	args := []string{"--seed", "1", "--difficulty", "3", "--name", "Test", "--delay", "0", "--max-turns", "200", "--data", data}
	var out, errOut bytes.Buffer
	if code := run(args, strings.NewReader(""), &out, &errOut); code != 0 {
		t.Fatalf("exit code %d: %s", code, errOut.String())
	}
	text := out.String()
	if !strings.HasPrefix(text, "Test sets out on difficulty \"Do or die\".\n") || !strings.Contains(text, "Result:       ") ||
		!strings.HasSuffix(text, strings.Repeat("=", 44)+"\n") {
		t.Fatal(text)
	}
	var again bytes.Buffer
	run(args, strings.NewReader(""), &again, &errOut)
	if again.String() != text {
		t.Fatal("the same seed replays the same game")
	}
}

func TestRunAsksAndUsesDefaultsAtEndOfInput(t *testing.T) {
	var out, errOut bytes.Buffer
	args := []string{"--seed", "2", "--delay", "0", "--max-turns", "1", "--data", testutil.DataDir(t)}
	if code := run(args, strings.NewReader(""), &out, &errOut); code != 0 {
		t.Fatalf("exit code %d: %s", code, errOut.String())
	}
	text := out.String()
	for _, want := range []string{"Choose one of the difficulties:\n 1 - Can I play, Daddy?", "No input, using difficulty 3",
		"How would you like to be known under: ", "Hero sets out on difficulty \"Do or die\"."} {
		if !strings.Contains(text, want) {
			t.Errorf("missing %q in\n%s", want, text)
		}
	}
}

func TestRunReportsErrors(t *testing.T) {
	var out, errOut bytes.Buffer
	args := []string{"--difficulty", "9", "--delay", "0", "--data", testutil.DataDir(t)}
	if code := run(args, strings.NewReader(""), &out, &errOut); code != 1 || errOut.String() != "Error: Unknown difficulty 9\n" {
		t.Fatalf("exit code %d, stderr %q", code, errOut.String())
	}
	errOut.Reset()
	args = []string{"--difficulty", "1", "--data", t.TempDir()}
	if code := run(args, strings.NewReader(""), &out, &errOut); code != 1 || !strings.HasPrefix(errOut.String(), "Error: Data folder not found: ") {
		t.Fatalf("exit code %d, stderr %q", code, errOut.String())
	}
}
