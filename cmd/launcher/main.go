package main

import (
	"context"
	_ "embed"
	"fmt"
	"net"
	"net/http"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"runtime"
	"syscall"
	"time"
)

//go:embed game.html
var embeddedGameHTML []byte

const preferredAddr = "127.0.0.1:47193"

func main() {
	// Bind fixed localhost port so localStorage auto-save persists reliably across runs.
	// If already running, reuse/open the existing instance cleanly.
	ln, err := net.Listen("tcp", preferredAddr)
	alreadyRunning := false
	var url string

	if err != nil {
		// Check if an existing instance of Tribunal of Ashes is already listening on preferredAddr
		if isExistingGameServer(preferredAddr) {
			alreadyRunning = true
			url = "http://" + preferredAddr
		} else {
			ln, err = net.Listen("tcp", "127.0.0.1:0")
			if err != nil {
				os.Exit(1)
			}
			url = "http://" + ln.Addr().String()
		}
	} else {
		url = "http://" + ln.Addr().String()
	}

	var srv *http.Server
	if !alreadyRunning {
		mux := http.NewServeMux()
		mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.Header().Set("Cache-Control", "no-store")
			_, _ = w.Write(embeddedGameHTML)
		})
		mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "text/plain")
			_, _ = w.Write([]byte("tribunal-of-ashes-ok"))
		})

		srv = &http.Server{Handler: mux}
		go func() {
			_ = srv.Serve(ln)
		}()
	}

	// Launch standalone native-style desktop window (no browser tabs/address bar)
	cmd, isolatedApp := launchStandaloneWindow(url)

	if alreadyRunning {
		// Existing instance serves the game; exit launcher cleanly.
		return
	}

	if cmd != nil && isolatedApp {
		// Wait until player closes the game window, then shut down cleanly.
		_ = cmd.Wait()
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		_ = srv.Shutdown(ctx)
		return
	}

	// Fallback: wait for interrupt if opened in user's shared browser
	sigCh := make(chan os.Signal, 1)
	signal.Notify(sigCh, os.Interrupt, syscall.SIGTERM)
	<-sigCh
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	_ = srv.Shutdown(ctx)
}

func isExistingGameServer(addr string) bool {
	client := &http.Client{Timeout: 300 * time.Millisecond}
	resp, err := client.Get("http://" + addr + "/health")
	if err != nil {
		return false
	}
	defer resp.Body.Close()
	return resp.StatusCode == http.StatusOK
}

func findWindowsChromium() string {
	candidates := []string{}
	pf := os.Getenv("ProgramFiles")
	pf86 := os.Getenv("ProgramFiles(x86)")
	localApp := os.Getenv("LOCALAPPDATA")

	if pf86 != "" {
		candidates = append(candidates,
			filepath.Join(pf86, "Microsoft", "Edge", "Application", "msedge.exe"),
			filepath.Join(pf86, "Google", "Chrome", "Application", "chrome.exe"),
			filepath.Join(pf86, "BraveSoftware", "Brave-Browser", "Application", "brave.exe"),
		)
	}
	if pf != "" {
		candidates = append(candidates,
			filepath.Join(pf, "Microsoft", "Edge", "Application", "msedge.exe"),
			filepath.Join(pf, "Google", "Chrome", "Application", "chrome.exe"),
			filepath.Join(pf, "BraveSoftware", "Brave-Browser", "Application", "brave.exe"),
		)
	}
	if localApp != "" {
		candidates = append(candidates,
			filepath.Join(localApp, "Microsoft", "Edge", "Application", "msedge.exe"),
			filepath.Join(localApp, "Google", "Chrome", "Application", "chrome.exe"),
			filepath.Join(localApp, "BraveSoftware", "Brave-Browser", "Application", "brave.exe"),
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

func getProfileDir() string {
	base := os.Getenv("LOCALAPPDATA")
	if base == "" {
		if d, err := os.UserConfigDir(); err == nil {
			base = d
		} else {
			base = os.TempDir()
		}
	}
	dir := filepath.Join(base, "TribunalOfAshes", "Profile")
	_ = os.MkdirAll(dir, 0o755)
	return dir
}

func launchStandaloneWindow(url string) (*exec.Cmd, bool) {
	if runtime.GOOS == "windows" {
		if browser := findWindowsChromium(); browser != "" {
			profileDir := getProfileDir()
			cmd := exec.Command(
				browser,
				fmt.Sprintf("--app=%s", url),
				fmt.Sprintf("--user-data-dir=%s", profileDir),
				"--window-size=1360,820",
				"--no-first-run",
				"--no-default-browser-check",
				"--disable-extensions",
			)
			if err := cmd.Start(); err == nil {
				return cmd, true
			}
		}
		// Fallback to default Windows browser
		cmd := exec.Command("rundll32", "url.dll,FileProtocolHandler", url)
		_ = cmd.Start()
		return cmd, false
	}

	// Non-Windows fallback (for local testing on Linux/macOS)
	fmt.Printf("Tribunal of Ashes running offline at %s\n", url)
	return nil, false
}
