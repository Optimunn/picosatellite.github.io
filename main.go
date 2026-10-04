package main

import (
	"bytes"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
)

var (
	tgToken  string
	tgChatID string
)

type contactRequest struct {
	Name    string `json:"name"`
	Email   string `json:"email"`
	Message string `json:"message"`
	Website string `json:"website"`
}

var emailRe = regexp.MustCompile(`^[^\s@]+@[^\s@]+\.[^\s@]+$`)

type visitor struct {
	count   int
	resetAt time.Time
}

var (
	visitors   = make(map[string]*visitor)
	visitorsMu sync.Mutex
)

func main() {
	loadDotEnv(".env")

	tgToken = os.Getenv("TG_TOKEN")
	tgChatID = os.Getenv("TG_CHAT_ID")

	port := flag.String("port", "8080", "порт для прослушивания")
	dir := flag.String("dir", ".", "папка со статикой")
	flag.Parse()

	go cleanupVisitors()

	abs, err := filepath.Abs(*dir)
	if err != nil {
		log.Fatal(err)
	}
	if _, err := os.Stat(abs); os.IsNotExist(err) {
		log.Fatalf("папка не найдена: %s", abs)
	}

	if tgToken == "" || tgChatID == "" {
		log.Println("⚠️  TG_TOKEN или TG_CHAT_ID не заданы — отправка в Telegram отключена")
	} else {
		log.Println("✅ Telegram-уведомления включены")
	}

	fs := http.FileServer(http.Dir(abs))

	mux := http.NewServeMux()

	mux.HandleFunc("/api/contact", handleContact)

	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/favicon.ico", "/apple-touch-icon.png", "/apple-touch-icon-precomposed.png":
			if _, err := os.Stat(filepath.Join(abs, r.URL.Path)); os.IsNotExist(err) {
				w.WriteHeader(http.StatusNoContent)
				return
			}
		}
		fs.ServeHTTP(w, r)
	})

	srv := &http.Server{
		Addr:         ":" + *port,
		Handler:      logRequests(mux),
		ReadTimeout:  10 * time.Second,
		WriteTimeout: 15 * time.Second,
	}

	printURLs(*port, abs)

	if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		log.Fatal(err)
	}
}

func handleContact(w http.ResponseWriter, r *http.Request) {
	ip := clientIP(r)

	var req contactRequest

	if req.Website != "" {
		log.Printf("honeypot сработал, IP=%s", clientIP(r))
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
		return
	}

	if !rateLimit(ip, 3, time.Minute) { // не больше 5 заявок в минуту
		log.Printf("rate limit: %s", ip)
		writeJSON(w, http.StatusTooManyRequests, map[string]string{
			"error": "Слишком много заявок. Подождите минуту.",
		})
		return
	}
	// CORS — на всякий случай, если открываешь с другого порта
	w.Header().Set("Access-Control-Allow-Origin", "*")
	w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
	w.Header().Set("Access-Control-Allow-Headers", "Content-Type")

	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json"})
		return
	}

	req.Name = strings.TrimSpace(req.Name)
	req.Email = strings.TrimSpace(req.Email)
	req.Message = strings.TrimSpace(req.Message)

	if len(req.Name) < 2 {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Имя слишком короткое"})
		return
	}
	if !emailRe.MatchString(req.Email) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Некорректный e-mail"})
		return
	}
	if len(req.Message) < 10 {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Сообщение слишком короткое"})
		return
	}

	// Отправляем в Telegram
	if tgToken != "" && tgChatID != "" {
		if err := sendToTelegram(req, r); err != nil {
			log.Printf("ошибка Telegram: %v", err)
			writeJSON(w, http.StatusBadGateway, map[string]string{"error": "Не удалось отправить заявку"})
			return
		}
	} else {
		log.Printf("заявка (Telegram отключён): %+v", req)
	}

	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func sendToTelegram(c contactRequest, r *http.Request) error {
	text := fmt.Sprintf(
		"📩 *Новая заявка с сайта*\n\n"+
			"👤 *Имя:* %s\n"+
			"✉️ *Email:* %s\n"+
			"💬 *Сообщение:*\n%s\n\n"+
			"🌐 IP: `%s`\n"+
			"🕒 %s",
		escapeMD(c.Name),
		escapeMD(c.Email),
		escapeMD(c.Message),
		clientIP(r),
		time.Now().Format("02/01/2006 15:04:05"),
	)

	payload := map[string]any{
		"chat_id":                  tgChatID,
		"text":                     text,
		"parse_mode":               "MarkdownV2",
		"disable_web_page_preview": true,
	}
	body, _ := json.Marshal(payload)
	url := fmt.Sprintf("https://api.telegram.org/bot%s/sendMessage", tgToken)
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Post(url, "application/json", bytes.NewReader(body))
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		b, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("telegram API %d: %s", resp.StatusCode, string(b))
	}
	return nil
}

// Экранирование для MarkdownV2
func escapeMD(s string) string {
	replacer := strings.NewReplacer(
		"_", "\\_", "*", "\\*", "[", "\\[", "]", "\\]",
		"(", "\\(", ")", "\\)", "~", "\\~", "`", "\\`",
		">", "\\>", "#", "\\#", "+", "\\+", "-", "\\-",
		"=", "\\=", "|", "\\|", "{", "\\{", "}", "\\}",
		".", "\\.", "!", "\\!",
	)
	return replacer.Replace(s)
}

func clientIP(r *http.Request) string {
	if ip := r.Header.Get("X-Forwarded-For"); ip != "" {
		return strings.Split(ip, ",")[0]
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(v)
}

func logRequests(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		next.ServeHTTP(w, r)
		log.Printf("%s %s %s", r.Method, r.URL.Path, time.Since(start))
	})
}

func printURLs(port, dir string) {
	fmt.Printf("\nСервер запущен\n")
	fmt.Printf("Папка:  %s\n", dir)
	fmt.Printf("Локально: http://localhost:%s\n", port)

	ifaces, err := net.Interfaces()
	if err != nil {
		return
	}
	for _, iface := range ifaces {
		if iface.Flags&net.FlagUp == 0 || iface.Flags&net.FlagLoopback != 0 {
			continue
		}
		addrs, _ := iface.Addrs()
		for _, addr := range addrs {
			var ip net.IP
			switch v := addr.(type) {
			case *net.IPNet:
				ip = v.IP
			case *net.IPAddr:
				ip = v.IP
			}
			if ip == nil || ip.IsLoopback() || ip.To4() == nil {
				continue
			}
			fmt.Printf("В сети:   http://%s:%s\n", ip.String(), port)
		}
	}
	fmt.Println()
}

func loadDotEnv(path string) {
	data, err := os.ReadFile(path)
	if err != nil {
		return
	}
	for _, line := range strings.Split(string(data), "\n") {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		parts := strings.SplitN(line, "=", 2)
		if len(parts) != 2 {
			continue
		}
		k := strings.TrimSpace(parts[0])
		v := strings.Trim(strings.TrimSpace(parts[1]), `"'`)
		if os.Getenv(k) == "" {
			os.Setenv(k, v)
		}
	}
}

func rateLimit(ip string, max int, window time.Duration) bool {
	visitorsMu.Lock()
	defer visitorsMu.Unlock()

	now := time.Now()
	v, ok := visitors[ip]
	if !ok || now.After(v.resetAt) {
		visitors[ip] = &visitor{count: 1, resetAt: now.Add(window)}
		return true
	}
	if v.count >= max {
		return false
	}
	v.count++
	return true
}

func cleanupVisitors() {
	for {
		time.Sleep(10 * time.Minute)
		visitorsMu.Lock()
		now := time.Now()
		for ip, v := range visitors {
			if now.After(v.resetAt) {
				delete(visitors, ip)
			}
		}
		visitorsMu.Unlock()
	}
}
