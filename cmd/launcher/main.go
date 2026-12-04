package main

import (
	"bytes"
	_ "embed"
	"fmt"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
)

//go:embed game.html
var embeddedGameHTML []byte

func main() {
	htmlPath, err := extractOfflineHTML()
	if err != nil {
		os.Exit(1)
	}

	if runtime.GOOS == "windows" {
		launchWindowsOffline(htmlPath)
		return
	}

	fmt.Printf("Extracted offline game to %s\n", htmlPath)
}

func extractOfflineHTML() (string, error) {
	dirs := []string{}
	if localApp := os.Getenv("LOCALAPPDATA"); localApp != "" {
		dirs = append(dirs, filepath.Join(localApp, "TribunalOfAshes"))
	}
	if cfgDir, err := os.UserConfigDir(); err == nil && cfgDir != "" {
		dirs = append(dirs, filepath.Join(cfgDir, "TribunalOfAshes"))
	}
	dirs = append(dirs, filepath.Join(os.TempDir(), "TribunalOfAshes"))

	var lastErr error
	for _, dir := range dirs {
		if err := os.MkdirAll(dir, 0o755); err != nil {
			lastErr = err
			continue
		}
		target := filepath.Join(dir, "Tribunal-of-Ashes.html")
		// Avoid rewriting if identical content already exists on disk
		if existing, err := os.ReadFile(target); err == nil && bytes.Equal(existing, embeddedGameHTML) {
			return target, nil
		}
		if err := os.WriteFile(target, embeddedGameHTML, 0o644); err != nil {
			lastErr = err
			continue
		}
		return target, nil
	}
	return "", lastErr
}

func toFileURI(localPath string) string {
	slashed := filepath.ToSlash(localPath)
	if !strings.HasPrefix(slashed, "/") {
		slashed = "/" + slashed
	}
	u := &url.URL{Path: slashed}
	return "file://" + u.EscapedPath()
}

func findWindowsChromium() string {
	candidates := []string{}
	pf := os.Getenv("ProgramFiles")
	pf86 := os.Getenv("ProgramFiles(x86)")
	localApp := os.Getenv("LOCALAPPDATA")

	for _, base := range []string{pf86, pf, localApp} {
		if base == "" {
			continue
		}
		candidates = append(candidates,
			filepath.Join(base, "Microsoft", "Edge", "Application", "msedge.exe"),
			filepath.Join(base, "Google", "Chrome", "Application", "chrome.exe"),
			filepath.Join(base, "BraveSoftware", "Brave-Browser", "Application", "brave.exe"),
		)
	}

	for _, p := range candidates {
		if _, err := os.Stat(p); err == nil {
			return p
		}
	}
	for _, bin := range []string{"msedge.exe", "chrome.exe", "brave.exe"} {
		if p, err := exec.LookPath(bin); err == nil {
			return p
		}
	}
	return ""
}

func launchWindowsOffline(htmlPath string) {
	fileURI := toFileURI(htmlPath)

	// 1. Open directly in standalone desktop app window (NO server, NO port, NO browser tabs)
	if browser := findWindowsChromium(); browser != "" {
		cmd := exec.Command(
			browser,
			"--app="+fileURI,
			"--window-size=1360,820",
			"--no-first-run",
			"--no-default-browser-check",
		)
		if err := cmd.Start(); err == nil {
			return
		}
	}

	// 2. Fallback: Windows native file association (default browser, direct file://)
	if err := exec.Command("rundll32", "url.dll,FileProtocolHandler", htmlPath).Start(); err == nil {
		return
	}

	// 3. Final fallback: shell start
	_ = exec.Command("cmd", "/c", "start", "", htmlPath).Start()
}
