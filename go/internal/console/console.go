// Package console reads lines from the console. The end of input (EOF) is
// reported as ok == false, so callers can fall back to a default value.
package console

import (
	"bufio"
	"fmt"
	"io"
	"strconv"
	"strings"
)

// Console reads lines from any input; prompts go to the given output.
type Console struct {
	reader *bufio.Reader
	eof    bool
}

// New returns a console on the given input.
func New(input io.Reader) *Console {
	return &Console{reader: bufio.NewReader(input)}
}

// Empty returns a console without input: every read reports EOF.
func Empty() *Console {
	return New(strings.NewReader(""))
}

// flusher is implemented by buffered outputs such as *bufio.Writer.
type flusher interface{ Flush() error }

// Flush flushes out if it is buffered.
func Flush(out io.Writer) {
	if f, ok := out.(flusher); ok {
		_ = f.Flush()
	}
}

// ReadLine prints the prompt (if not empty) and reads one line. It returns
// the trimmed line, or ok == false at the end of input.
func (c *Console) ReadLine(prompt string, out io.Writer) (line string, ok bool) {
	if prompt != "" {
		fmt.Fprintln(out, prompt)
		Flush(out)
	}
	if c.eof {
		return "", false
	}
	text, err := c.reader.ReadString('\n')
	if err != nil && text == "" {
		// a read error is treated like the end of input
		c.eof = true
		return "", false
	}
	return strings.TrimSpace(text), true
}

// ReadInt reads an integer, asking again on invalid input. It returns
// ok == false at the end of input.
func (c *Console) ReadInt(prompt string, out io.Writer) (number int, ok bool) {
	message := prompt
	for {
		line, ok := c.ReadLine(message, out)
		if !ok {
			return 0, false
		}
		value, err := strconv.ParseInt(line, 10, 32)
		if err == nil {
			return int(value), true
		}
		message = "Please enter a number:"
	}
}

// IsEOF reports whether the end of input was reached.
func (c *Console) IsEOF() bool { return c.eof }
