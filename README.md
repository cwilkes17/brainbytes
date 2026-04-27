# BrainBytes

BrainBytes is a timed keyboard game designed to maximize achieved bit rate:

`B = log2(N - 1) * max(Sc - Si, 0) / t`

## Requirements

Install these first:

- [Go](https://go.dev/dl/) 1.25+ (includes the `go` toolchain)
- [Node.js](https://nodejs.org/) 20+ (includes `npm`)
- ya might need vite (npm install vite)
- POSIX shell for `run.sh` (`bash`/`zsh`; defaults on macOS/Linux)

## Current architecture

- Frontend: React + TypeScript + Vite in `web/`
- Backend: Go HTTP server in `main.go`
- Persistence: append-only `HALL_OF_FAME.txt` at repo root

The Go backend:
- serves static frontend assets from `web/dist`
- accepts score submissions at `POST /api/scores`
- exposes leaderboard entries at `GET /api/hall-of-fame`

## Game design choices

- Session length: 60 seconds
- Modes:
  - `N=8`: home-row keys `ASDFJKL;` (single-key only)
  - `N=12`: home-row keys + limited chords `A+S`, `D+F`, `J+K`, `L+;`
  - `N=26`: full alphabet `A-Z`
  - `N=4`: reduced set `E,F,J,I`
- Target letters are sampled uniformly at random with replacement
- Score counters:
  - `Sc`: correct selections
  - `Si`: incorrect selections
- Running bit rate `B` is visible during gameplay
- Selectable key boxes are rendered in keyboard-like positions
- Correct input flashes green; incorrect input flashes red

## Run locally

### One command

```bash
./run.sh
```

Then open [http://localhost:8080](http://localhost:8080).

### Manual

```bash
npm web install
npm web run build
go run .
```


