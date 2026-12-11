package rules

import "testing"

func TestRoundHalfUpMatchesJava(t *testing.T) {
	cases := map[float64]int{2.5: 3, 2.49: 2, -2.5: -2, -2.51: -3, 1100.0: 1100, 0.5: 1}
	for in, want := range cases {
		if got := RoundHalfUp(in); got != want {
			t.Errorf("RoundHalfUp(%v) = %d, want %d", in, got, want)
		}
	}
}
