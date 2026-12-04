package main

import "testing"

func TestToFileURI(t *testing.T) {
	got := toFileURI(`C:/Users/Budi Santoso/AppData/Local/TribunalOfAshes/Tribunal-of-Ashes.html`)
	want := `file:///C:/Users/Budi%20Santoso/AppData/Local/TribunalOfAshes/Tribunal-of-Ashes.html`
	if got != want {
		t.Fatalf("toFileURI mismatch:\ngot:  %s\nwant: %s", got, want)
	}
}
