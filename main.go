package main

import (
	"bufio"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"
)

type scoreRequest struct {
	PlayerName string  `json:"playerName"`
	Score      float64 `json:"score"`
	GameType   string  `json:"gameType"`
}

type hallEntry struct {
	Timestamp  string  `json:"timestamp"`
	PlayerName string  `json:"playerName"`
	Score      float64 `json:"score"`
	GameType   string  `json:"gameType"`
}

func setCORSHeaders(w http.ResponseWriter) {
	w.Header().Set("Access-Control-Allow-Origin", "*")
	w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
}

func appendHallOfFame(playerName string, score float64, gameType string) error {
	f, err := os.OpenFile("HALL_OF_FAME.txt", os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o644)
	if err != nil {
		return err
	}
	defer f.Close()

	line := fmt.Sprintf("%s | %s | %.4f | %s\n", time.Now().Format(time.RFC3339), playerName, score, gameType)
	_, err = f.WriteString(line)
	return err
}

func readHallOfFame() ([]hallEntry, error) {
	f, err := os.OpenFile("HALL_OF_FAME.txt", os.O_RDONLY|os.O_CREATE, 0o644)
	if err != nil {
		return nil, err
	}
	defer f.Close()

	entries := make([]hallEntry, 0)
	scanner := bufio.NewScanner(f)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" {
			continue
		}
		parts := strings.Split(line, " | ")
		if len(parts) < 3 {
			continue
		}
		score, err := strconv.ParseFloat(parts[2], 64)
		if err != nil {
			continue
		}
		gameType := "unknown"
		if len(parts) >= 4 && strings.TrimSpace(parts[3]) != "" {
			gameType = strings.TrimSpace(parts[3])
		}
		entries = append(entries, hallEntry{
			Timestamp:  parts[0],
			PlayerName: parts[1],
			Score:      score,
			GameType:   gameType,
		})
	}

	if err := scanner.Err(); err != nil {
		return nil, err
	}

	// Return most recent first, since file is append-only.
	for i, j := 0, len(entries)-1; i < j; i, j = i+1, j-1 {
		entries[i], entries[j] = entries[j], entries[i]
	}
	return entries, nil
}

func scoreHandler(w http.ResponseWriter, r *http.Request) {
	setCORSHeaders(w)
	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusNoContent)
		return
	}

	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	defer r.Body.Close()
	body, err := io.ReadAll(io.LimitReader(r.Body, 1<<20))
	if err != nil {
		http.Error(w, "failed to read body", http.StatusBadRequest)
		return
	}

	var payload scoreRequest
	if err := json.Unmarshal(body, &payload); err != nil {
		http.Error(w, "invalid json", http.StatusBadRequest)
		return
	}
	if payload.PlayerName == "" {
		http.Error(w, "playerName is required", http.StatusBadRequest)
		return
	}
	if strings.TrimSpace(payload.GameType) == "" {
		http.Error(w, "gameType is required", http.StatusBadRequest)
		return
	}

	if err := appendHallOfFame(payload.PlayerName, payload.Score, payload.GameType); err != nil {
		http.Error(w, "failed to save score", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]string{"status": "ok"})
}

func hallOfFameHandler(w http.ResponseWriter, r *http.Request) {
	setCORSHeaders(w)
	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	entries, err := readHallOfFame()
	if err != nil {
		http.Error(w, "failed to read hall of fame", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(entries)
}

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("/api/scores", scoreHandler)
	mux.HandleFunc("/api/hall-of-fame", hallOfFameHandler)

	dist := http.FileServer(http.Dir("web/dist"))
	mux.Handle("/", dist)

	addr := ":8080"
	log.Printf("BrainBytes server listening on %s", addr)
	log.Printf("Serving web app from web/dist")
	if err := http.ListenAndServe(addr, mux); err != nil {
		log.Fatal(err)
	}
}
