import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Play, Pause, SkipBack, SkipForward, Clock, X, Gauge, Film } from 'lucide-react';
import Editor from '@monaco-editor/react';

interface CodeSnapshot {
    /** Milliseconds since the recording started */
    t: number;
    /** Full code content at this point */
    c: string;
}

interface ReplayLog {
    snapshots?: CodeSnapshot[];
    events?: Array<{ t: number; ins: number; del?: number }>;
    pastes?: Array<{ t: number; text: string }>;
    tab_switches?: number;
    language?: string;
    duration_ms?: number;
}

interface CodePlaybackProps {
    replayLog: ReplayLog;
    language: string;
    onClose: () => void;
}

const SPEED_OPTIONS = [0.5, 1, 2, 4, 8];

const fmtTime = (ms: number) => {
    const totalSec = Math.floor(ms / 1000);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

const CodePlayback: React.FC<CodePlaybackProps> = ({ replayLog, language, onClose }) => {
    const snapshots = replayLog.snapshots || [];
    const duration = replayLog.duration_ms || (snapshots.length > 0 ? snapshots[snapshots.length - 1].t : 0);

    const [currentTime, setCurrentTime] = useState(0);
    const [isPlaying, setIsPlaying] = useState(false);
    const [speed, setSpeed] = useState(1);
    const [currentCode, setCurrentCode] = useState(snapshots[0]?.c ?? '');
    const [snapshotIdx, setSnapshotIdx] = useState(0);

    const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const timeRef = useRef(0);
    const speedRef = useRef(1);

    useEffect(() => { speedRef.current = speed; }, [speed]);

    // Get code at a given time by finding the latest snapshot <= time
    const getCodeAtTime = useCallback((time: number): { code: string; idx: number } => {
        if (snapshots.length === 0) return { code: '', idx: 0 };
        let lo = 0, hi = snapshots.length - 1;
        while (lo < hi) {
            const mid = Math.ceil((lo + hi) / 2);
            if (snapshots[mid].t <= time) lo = mid;
            else hi = mid - 1;
        }
        return { code: snapshots[lo].c, idx: lo };
    }, [snapshots]);

    // Update code when currentTime changes
    useEffect(() => {
        const { code, idx } = getCodeAtTime(currentTime);
        setCurrentCode(code);
        setSnapshotIdx(idx);
    }, [currentTime, getCodeAtTime]);

    // Play/pause logic
    useEffect(() => {
        if (isPlaying) {
            const TICK = 50; // ms per tick for smooth playback
            intervalRef.current = setInterval(() => {
                timeRef.current += TICK * speedRef.current;
                if (timeRef.current >= duration) {
                    timeRef.current = duration;
                    setCurrentTime(duration);
                    setIsPlaying(false);
                } else {
                    setCurrentTime(Math.round(timeRef.current));
                }
            }, TICK);
        }
        return () => {
            if (intervalRef.current) clearInterval(intervalRef.current);
        };
    }, [isPlaying, duration]);

    const togglePlay = () => {
        if (currentTime >= duration) {
            // Reset to start if at the end
            timeRef.current = 0;
            setCurrentTime(0);
        }
        timeRef.current = currentTime;
        setIsPlaying(p => !p);
    };

    const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
        const t = parseInt(e.target.value, 10);
        timeRef.current = t;
        setCurrentTime(t);
        if (isPlaying) {
            if (intervalRef.current) clearInterval(intervalRef.current);
            intervalRef.current = null;
            setIsPlaying(false);
        }
    };

    const skipForward = () => {
        const next = Math.min(currentTime + 5000, duration);
        timeRef.current = next;
        setCurrentTime(next);
    };

    const skipBack = () => {
        const prev = Math.max(currentTime - 5000, 0);
        timeRef.current = prev;
        setCurrentTime(prev);
    };

    const cycleSpeed = () => {
        const idx = SPEED_OPTIONS.indexOf(speed);
        setSpeed(SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length]);
    };

    // Keyboard shortcuts
    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            if (e.key === ' ' || e.key === 'k') { e.preventDefault(); togglePlay(); }
            else if (e.key === 'ArrowRight') { e.preventDefault(); skipForward(); }
            else if (e.key === 'ArrowLeft') { e.preventDefault(); skipBack(); }
            else if (e.key === 'Escape') { onClose(); }
        };
        window.addEventListener('keydown', handler);
        return () => window.removeEventListener('keydown', handler);
    }, [currentTime, isPlaying]);

    const progress = duration > 0 ? (currentTime / duration) * 100 : 0;
    const monacoLang = language === 'c++' || language === 'cpp' ? 'cpp' : language;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-background/80 backdrop-blur-sm" onClick={onClose} />
            <div className="relative bg-card w-full max-w-5xl h-[88vh] rounded-2xl border border-border overflow-hidden z-10 shadow-2xl flex flex-col">
                {/* Header */}
                <div className="px-6 py-3 bg-foreground/[0.02] border-b border-border flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
                            <Film className="w-4 h-4 text-primary" />
                        </div>
                        <div>
                            <h2 className="font-bold text-foreground text-sm">Code Playback</h2>
                            <p className="text-[10px] text-muted-foreground">
                                {snapshots.length} snapshots · {fmtTime(duration)} total
                                {replayLog.tab_switches ? ` · ${replayLog.tab_switches} tab switches` : ''}
                            </p>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-2 text-muted-foreground/40 hover:text-foreground transition-colors">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Editor */}
                <div className="flex-1 overflow-hidden relative">
                    <Editor
                        height="100%"
                        theme="vs-dark"
                        language={monacoLang}
                        value={currentCode}
                        options={{
                            minimap: { enabled: false },
                            fontSize: 13,
                            readOnly: true,
                            scrollBeyondLastLine: false,
                            automaticLayout: true,
                            padding: { top: 16, bottom: 16 },
                            fontFamily: "'Fira Code', 'Cascadia Code', 'JetBrains Mono', monospace",
                            fontLigatures: true,
                            lineHeight: 22,
                            renderLineHighlight: 'gutter',
                            wordWrap: 'on',
                        }}
                    />
                    {/* Time overlay */}
                    <div className="absolute top-3 right-6 px-3 py-1.5 bg-foreground/10 border border-border rounded-lg backdrop-blur-sm flex items-center gap-2">
                        <Clock className="w-3 h-3 text-muted-foreground" />
                        <span className="text-xs font-mono text-foreground/70">{fmtTime(currentTime)}</span>
                        <span className="text-[10px] text-muted-foreground">/ {fmtTime(duration)}</span>
                    </div>
                    {/* Snapshot counter */}
                    <div className="absolute bottom-3 right-6 px-3 py-1.5 bg-foreground/10 border border-border rounded-lg backdrop-blur-sm">
                        <span className="text-[10px] text-muted-foreground font-medium">
                            Snapshot {snapshotIdx + 1} / {snapshots.length}
                        </span>
                    </div>
                </div>

                {/* Playback Controls */}
                <div className="px-6 py-4 bg-foreground/[0.02] border-t border-border shrink-0">
                    {/* Timeline */}
                    <div className="mb-3 relative group">
                        <div className="h-1.5 w-full bg-foreground/10 rounded-full overflow-hidden">
                            <div
                                className="h-full bg-primary rounded-full transition-[width] duration-75"
                                style={{ width: `${progress}%` }}
                            />
                        </div>
                        {/* Snapshot markers */}
                        <div className="absolute top-0 left-0 right-0 h-1.5 pointer-events-none">
                            {snapshots.map((snap, i) => {
                                const pos = duration > 0 ? (snap.t / duration) * 100 : 0;
                                return (
                                    <div
                                        key={i}
                                        className="absolute top-0 w-0.5 h-1.5 bg-foreground/20 rounded-full"
                                        style={{ left: `${pos}%` }}
                                    />
                                );
                            })}
                        </div>
                        {/* Range input overlay for seeking */}
                        <input
                            type="range"
                            min={0}
                            max={duration}
                            value={currentTime}
                            onChange={handleSeek}
                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        />
                    </div>

                    {/* Controls row */}
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <button
                                onClick={skipBack}
                                className="p-2 text-muted-foreground hover:text-foreground transition-colors rounded-lg hover:bg-foreground/5"
                                title="Back 5s (←)"
                            >
                                <SkipBack className="w-4 h-4" />
                            </button>
                            <button
                                onClick={togglePlay}
                                className="w-10 h-10 rounded-full bg-primary hover:brightness-110 text-white flex items-center justify-center transition-all shadow-lg shadow-primary/20"
                                title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
                            >
                                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                            </button>
                            <button
                                onClick={skipForward}
                                className="p-2 text-muted-foreground hover:text-foreground transition-colors rounded-lg hover:bg-foreground/5"
                                title="Forward 5s (→)"
                            >
                                <SkipForward className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="flex items-center gap-4 text-xs text-muted-foreground">
                            <span className="font-mono">
                                {fmtTime(currentTime)} / {fmtTime(duration)}
                            </span>
                            <button
                                onClick={cycleSpeed}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-foreground/5 hover:bg-foreground/10 border border-border transition-colors font-medium"
                                title="Change playback speed"
                            >
                                <Gauge className="w-3 h-3" />
                                {speed}×
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default CodePlayback;
