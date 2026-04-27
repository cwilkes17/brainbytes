import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import './App.css'

const SESSION_SECONDS = 60
const KEY_LAYOUT: Record<string, { row: number; col: number }> = {
  Q: { row: 1, col: 1 },
  W: { row: 1, col: 2 },
  E: { row: 1, col: 3 },
  R: { row: 1, col: 4 },
  T: { row: 1, col: 5 },
  Y: { row: 1, col: 6 },
  U: { row: 1, col: 7 },
  I: { row: 1, col: 8 },
  O: { row: 1, col: 9 },
  P: { row: 1, col: 10 },
  A: { row: 2, col: 1 },
  S: { row: 2, col: 2 },
  D: { row: 2, col: 3 },
  F: { row: 2, col: 4 },
  G: { row: 2, col: 5 },
  H: { row: 2, col: 6 },
  J: { row: 2, col: 7 },
  K: { row: 2, col: 8 },
  L: { row: 2, col: 9 },
  ';': { row: 2, col: 10 },
  Z: { row: 3, col: 1 },
  X: { row: 3, col: 2 },
  C: { row: 3, col: 3 },
  V: { row: 3, col: 4 },
  B: { row: 3, col: 5 },
  N: { row: 3, col: 6 },
  M: { row: 3, col: 7 },
}

type ModeId = 'n8' | 'n36' | 'n26' | 'n4'
type KeyFeedback = { letter: string; result: 'correct' | 'incorrect' } | null
type LeaderboardEntry = { timestamp: string; playerName: string; score: number; gameType?: string }

type ModeOption = {
  id: ModeId
  label: string
  letters: string[]
  symbols: string[]
  isChorded: boolean
}

const HOME_ROW_KEYS = ['A', 'S', 'D', 'F', 'J', 'K', 'L', ';']
const HOME_ROW_ALLOWED_CHORDS = ['A+S', 'D+F', 'J+K', 'L+;']
const HOME_ROW_KEY_INDEX: Record<string, number> = HOME_ROW_KEYS.reduce<Record<string, number>>((acc, key, index) => {
  acc[key] = index
  return acc
}, {})

function canonicalSymbol(keys: string[]): string {
  return [...keys]
    .sort((a, b) => {
      const ai = HOME_ROW_KEY_INDEX[a]
      const bi = HOME_ROW_KEY_INDEX[b]
      if (ai === undefined || bi === undefined) {
        return a.localeCompare(b)
      }
      return ai - bi
    })
    .join('+')
}

const MODE_OPTIONS: ModeOption[] = [
  {
    id: 'n8',
    label: 'N=8 Home Keys (ASDFJKL;)',
    letters: HOME_ROW_KEYS,
    symbols: HOME_ROW_KEYS,
    isChorded: false,
  },
  {
    id: 'n36',
    label: 'N=12 Home Keys + Chords',
    letters: HOME_ROW_KEYS,
    symbols: [...HOME_ROW_KEYS, ...HOME_ROW_ALLOWED_CHORDS],
    isChorded: true,
  },
  {
    id: 'n26',
    label: 'N=26 Full Alpha Keyboard',
    letters: [
      'A',
      'B',
      'C',
      'D',
      'E',
      'F',
      'G',
      'H',
      'I',
      'J',
      'K',
      'L',
      'M',
      'N',
      'O',
      'P',
      'Q',
      'R',
      'S',
      'T',
      'U',
      'V',
      'W',
      'X',
      'Y',
      'Z',
    ],
    symbols: [
      'A',
      'B',
      'C',
      'D',
      'E',
      'F',
      'G',
      'H',
      'I',
      'J',
      'K',
      'L',
      'M',
      'N',
      'O',
      'P',
      'Q',
      'R',
      'S',
      'T',
      'U',
      'V',
      'W',
      'X',
      'Y',
      'Z',
    ],
    isChorded: false,
  },
  {
    id: 'n4',
    label: 'N=4 Small Set (E, F, J, I)',
    letters: ['E', 'F', 'J', 'I'],
    symbols: ['E', 'F', 'J', 'I'],
    isChorded: false,
  },
]

function randomLetter(): string {
  return MODE_OPTIONS[0].symbols[Math.floor(Math.random() * MODE_OPTIONS[0].symbols.length)]
}

function randomLetterFrom(letters: string[]): string {
  return letters[Math.floor(Math.random() * letters.length)]
}

function App() {
  const [playerNameInput, setPlayerNameInput] = useState('')
  const [playerName, setPlayerName] = useState('')
  const [mode, setMode] = useState<ModeId>('n8')
  const [target, setTarget] = useState<string>(HOME_ROW_KEYS[0])
  const [correct, setCorrect] = useState(0)
  const [incorrect, setIncorrect] = useState(0)
  const [timeLeft, setTimeLeft] = useState(0)
  const [isFinished, setIsFinished] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  const [saveMessage, setSaveMessage] = useState('')
  const [keyFeedback, setKeyFeedback] = useState<KeyFeedback>(null)
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([])
  const [leaderboardError, setLeaderboardError] = useState('')
  const hasSavedRef = useRef(false)
  const feedbackTimerRef = useRef<number | null>(null)
  const chordTimerRef = useRef<number | null>(null)
  const pendingChordKeyRef = useRef<string | null>(null)
  const activeMode = useMemo(() => MODE_OPTIONS.find((item) => item.id === mode) ?? MODE_OPTIONS[0], [mode])
  const letters = activeMode.letters
  const symbols = activeMode.symbols
  const elapsed = SESSION_SECONDS - timeLeft
  const isRunning = playerName !== '' && timeLeft > 0
  const n = symbols.length

  const bitRate = useMemo(() => {
    if (elapsed <= 0) {
      return 0
    }
    const payloadBits = Math.log2(n - 1)
    const netSelections = Math.max(correct - incorrect, 0)
    return (payloadBits * netSelections) / elapsed
  }, [correct, elapsed, incorrect, n])

  const statusText = useMemo(() => {
    if (isRunning) {
      if (activeMode.isChorded) {
        return `Player: ${playerName} — Press home key(s); two-key chords are allowed`
      }
      return `Player: ${playerName} — Press the matching key`
    }
    if (isFinished) {
      return `Run complete for ${playerName}`
    }
    if (playerName) {
      return 'Ready to play'
    }
    return 'Enter your name to start'
  }, [activeMode.isChorded, isFinished, isRunning, playerName])

  useEffect(() => {
    if (!isRunning) {
      return
    }

    const timer = window.setInterval(() => {
      setTimeLeft((current) => {
        if (current <= 1) {
          window.clearInterval(timer)
          setIsFinished(true)
          return 0
        }
        return current - 1
      })
    }, 1000)

    return () => {
      window.clearInterval(timer)
    }
  }, [isRunning])

  useEffect(() => {
    if (!isRunning) {
      return
    }

    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key === ';' ? ';' : event.key.toUpperCase()
      if (!letters.includes(key)) {
        return
      }

      const commitInput = (inputSymbol: string, feedbackKey: string) => {
        const isCorrect = inputSymbol === target
        if (isCorrect) {
          setCorrect((current) => current + 1)
        } else {
          setIncorrect((current) => current + 1)
        }
        setKeyFeedback({ letter: feedbackKey, result: isCorrect ? 'correct' : 'incorrect' })
        if (feedbackTimerRef.current !== null) {
          window.clearTimeout(feedbackTimerRef.current)
        }
        feedbackTimerRef.current = window.setTimeout(() => {
          setKeyFeedback(null)
        }, 180)
        setTarget(randomLetterFrom(symbols))
      }

      if (activeMode.isChorded) {
        const pending = pendingChordKeyRef.current
        if (pending !== null && pending !== key) {
          if (chordTimerRef.current !== null) {
            window.clearTimeout(chordTimerRef.current)
          }
          const symbol = canonicalSymbol([pending, key])
          if (HOME_ROW_ALLOWED_CHORDS.includes(symbol)) {
            pendingChordKeyRef.current = null
            commitInput(symbol, symbol)
            return
          }

          // Disallowed pair: resolve prior pending as singleton, then start a new pending key.
          commitInput(pending, pending)
          pendingChordKeyRef.current = key
          chordTimerRef.current = window.setTimeout(() => {
            if (pendingChordKeyRef.current !== null) {
              const single = pendingChordKeyRef.current
              pendingChordKeyRef.current = null
              commitInput(single, single)
            }
          }, 120)
          return
        }

        pendingChordKeyRef.current = key
        if (chordTimerRef.current !== null) {
          window.clearTimeout(chordTimerRef.current)
        }
        chordTimerRef.current = window.setTimeout(() => {
          if (pendingChordKeyRef.current !== null) {
            const single = pendingChordKeyRef.current
            pendingChordKeyRef.current = null
            commitInput(single, single)
          }
        }, 120)
        return
      }

      commitInput(key, key)
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      if (chordTimerRef.current !== null) {
        window.clearTimeout(chordTimerRef.current)
      }
      pendingChordKeyRef.current = null
    }
  }, [activeMode.isChorded, isRunning, letters, symbols, target])

  const loadHallOfFame = async () => {
    try {
      setLeaderboardError('')
      const response = await fetch('/api/hall-of-fame')
      if (!response.ok) {
        throw new Error('failed to load hall of fame')
      }
      const items = (await response.json()) as LeaderboardEntry[]
      setLeaderboard(items.slice(0, 10))
    } catch {
      setLeaderboardError('Could not load Hall of Fame')
    }
  }

  useEffect(() => {
    void loadHallOfFame()
  }, [])

  const saveResult = async () => {
    setIsSaving(true)
    setSaveFailed(false)
    setSaveMessage('')

    try {
      const response = await fetch('/api/scores', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          playerName,
          score: Number(bitRate.toFixed(4)),
          gameType: activeMode.label,
        }),
      })

      if (!response.ok) {
        throw new Error('save failed')
      }
      setSaveMessage('Score saved to Hall of Fame')
      await loadHallOfFame()
    } catch {
      setSaveFailed(true)
      setSaveMessage('Could not save score')
    } finally {
      setIsSaving(false)
    }
  }

  useEffect(() => {
    if (!isFinished || hasSavedRef.current) {
      return
    }

    hasSavedRef.current = true
    void saveResult()
  }, [activeMode.label, bitRate, isFinished, playerName])

  const startRun = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmedName = playerNameInput.trim()
    if (!trimmedName) {
      return
    }

    setPlayerName(trimmedName)
    setCorrect(0)
    setIncorrect(0)
    setTimeLeft(SESSION_SECONDS)
    setTarget(randomLetterFrom(symbols))
    setIsFinished(false)
    setSaveMessage('')
    setSaveFailed(false)
    setKeyFeedback(null)
    pendingChordKeyRef.current = null
    hasSavedRef.current = false
  }

  const replayRun = () => {
    setPlayerName('')
    setPlayerNameInput('')
    setCorrect(0)
    setIncorrect(0)
    setTimeLeft(0)
    setTarget(randomLetter())
    setIsFinished(false)
    setSaveMessage('')
    setSaveFailed(false)
    setKeyFeedback(null)
    pendingChordKeyRef.current = null
    hasSavedRef.current = false
  }

  const restartGame = () => {
    setPlayerName('')
    setPlayerNameInput('')
    setMode('n8')
    setTarget(HOME_ROW_KEYS[0])
    setCorrect(0)
    setIncorrect(0)
    setTimeLeft(0)
    setIsFinished(false)
    setIsSaving(false)
    setSaveFailed(false)
    setSaveMessage('')
    setKeyFeedback(null)
    setLeaderboardError('')
    pendingChordKeyRef.current = null
    hasSavedRef.current = false
  }

  const finalScoreText = bitRate.toFixed(2)

  return (
    <main className="game">
      <h1>BrainBytes</h1>
      <p className="status">{statusText}</p>

      {!playerName && (
        <form className="nameForm" onSubmit={startRun}>
          <label className="label" htmlFor="playerName">
            Player Name
          </label>
          <input
            id="playerName"
            className="nameInput"
            value={playerNameInput}
            maxLength={32}
            onChange={(event) => setPlayerNameInput(event.target.value)}
            placeholder="Enter name"
            autoFocus
          />
          <label className="label" htmlFor="mode">
            Mode
          </label>
          <select
            id="mode"
            className="modeSelect"
            value={mode}
            onChange={(event) => setMode(event.target.value as ModeId)}
          >
            {MODE_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
          <button className="button" type="submit">
            Start 60s Run
          </button>
        </form>
      )}

      <section className="hud">
        <div className="tile">
          <span className="label">Time</span>
          <span className="value">{timeLeft}s</span>
        </div>
        <div className="tile">
          <span className="label">Sc</span>
          <span className="value">{correct}</span>
        </div>
        <div className="tile">
          <span className="label">Si</span>
          <span className="value">{incorrect}</span>
        </div>
        <div className="tile tileBitRate">
          <span className="label">B (bps)</span>
          <span className="value">{bitRate.toFixed(2)}</span>
        </div>
        <div className="tile">
          <span className="label">N</span>
          <span className="value">{n}</span>
        </div>
      </section>

      <section className="targetPanel">
        <span className="label">Target</span>
        <span className="target">{target}</span>
      </section>

      <section className="keyGrid" aria-label="Selectable keys in keyboard positions">
        {letters.map((letter) => {
          const isTarget = target.split('+').includes(letter)
          const feedbackClass =
            keyFeedback?.letter.split('+').includes(letter)
              ? keyFeedback.result === 'correct'
                ? 'keyCorrect'
                : 'keyIncorrect'
              : ''
          const layout = KEY_LAYOUT[letter] ?? { row: 1, col: 1 }
          const rowOffset = mode === 'n26' ? (layout.row - 1) * 0.35 : 0
          return (
            <div
              key={letter}
              className={`key ${isTarget ? 'keyTarget' : ''} ${feedbackClass}`.trim()}
              style={{
                gridColumnStart: layout.col,
                gridRowStart: layout.row,
                marginLeft: `${rowOffset}rem`,
              }}
            >
              {letter}
            </div>
          )
        })}
      </section>

      <section className="leaderboard">
        <h2>Hall of Fame</h2>
        {leaderboardError && <p className="saveStatus">{leaderboardError}</p>}
        {!leaderboardError && leaderboard.length === 0 && <p className="saveStatus">No scores yet.</p>}
        {!leaderboardError && leaderboard.length > 0 && (
          <ol className="leaderboardList">
            {leaderboard.map((entry, index) => (
              <li key={`${entry.timestamp}-${entry.playerName}-${index}`}>
                <span>{entry.playerName}</span>
                <span>{entry.score.toFixed(2)} bps</span>
                <span>{entry.gameType ?? 'unknown'}</span>
                <span>{new Date(entry.timestamp).toLocaleString()}</span>
              </li>
            ))}
          </ol>
        )}
        <button className="button restartButton" type="button" onClick={restartGame}>
          Restart Game
        </button>
      </section>

      {isFinished && (
        <div className="overlay">
          <div className="overlayCard">
            <h2>Run Complete</h2>
            <p>{playerName}</p>
            <p>Score (B): {finalScoreText} bps</p>
            <p>
              Sc: {correct} | Si: {incorrect}
            </p>
            <button className="button" type="button" onClick={replayRun}>
              Replay
            </button>
            <p className="saveStatus">{isSaving ? 'Saving...' : saveMessage}</p>
            {saveFailed && (
              <button className="button retryButton" type="button" onClick={() => void saveResult()}>
                Retry Save
              </button>
            )}
          </div>
        </div>
      )}
    </main>
  )
}

export default App
