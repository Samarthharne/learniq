import React, { useState, useEffect, useRef, useCallback } from 'react';
import Editor from '@monaco-editor/react';
import {
    Play, Pause, SkipBack, SkipForward, X, Gauge, Film,
    AlertTriangle, Clock, Activity, Clipboard,
} from 'lucide-react';

interface CodeSnapshot { t: number; c: string; }
interface PasteEvent { t: number; text: string; }

interface ReplayLog {
    snapshots?: CodeSnapshot[];
    events?: Array<{ t: number; ins: number; del?: number }>;
    pastes?: PasteEvent[];
    tab_switches?: number;
    duration_ms?: number;
}

interface CodeReplayViewerProps {
    replayLog: ReplayLog;
    language: string;
    studentName?: string;
    onClose: () => void;
}

const SPEED_OPTIONS = [0.25, 0.5, 1, 2, 4, 8];
const TICK_MS = 50;

const fmtTime = (ms: number) => {
    const s = Math.floor(ms / 1000);
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

const toMonacoLang = (lang: string) => (lang === 'c++' || lang === 'cpp' ? 'cpp' : lang);

/**
 * Smoothly interpolate between two code strings at progress [0, 1].
 *
 * Strategy: find the common prefix/suffix, then animate the "middle" diff:
 *   - first half  → erase characters from `a`'s middle
 *   - second half → type in characters from `b`'s middle
 *
 * This gives a delete-then-insert animation that looks like real typing.
 */
function interpolateCode(a: string, b: string, progress: number): string {
    if (progress <= 0) return a;
    if (progress >= 1) return b;
    if (a === b)       return a;

    // Common prefix
    let pre = 0;
    const minLen = Math.min(a.length, b.length);
    while (pre < minLen && a[pre] === b[pre]) pre++;

    // Common suffix (must not overlap the prefix)
    let suf = 0;
    while (
        suf < minLen - pre &&
        a[a.length - 1 - suf] === b[b.length - 1 - suf]
    ) suf++;

    const prefix  = a.slice(0, pre);
    const suffix  = suf > 0 ? a.slice(a.length - suf) : '';
    const aMid    = a.slice(pre, a.length - suf);
    const bMid    = b.slice(pre, b.length - suf);

    if (progress < 0.5) {
        // Erase aMid
        const keep = Math.ceil(aMid.length * (1 - progress * 2));
        return prefix + aMid.slice(0, keep) + suffix;
    } else {
        // Insert bMid
        const insert = Math.ceil(bMid.length * (progress * 2 - 1));
        return prefix + bMid.slice(0, insert) + suffix;
    }
}

// ── Sub-components ─────────────────────────────────────────────────────────────

const StatBadge: React.FC<{ icon: React.ReactNode; label: string; color: 'emerald' | 'red' | 'orange' | 'yellow'; title: string }> = ({ icon, label, color, title }) => {
    const cls = {
        emerald: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400',
        red: 'bg-red-500/10 border-red-500/20 text-red-400',
        orange: 'bg-orange-500/10 border-orange-500/20 text-orange-400',
        yellow: 'bg-yellow-500/10 border-yellow-500/20 text-yellow-400',
    }[color];
    return (
        <div title={title} className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold ${cls}`}>
            {icon}<span>{label}</span>
        </div>
    );
};

const CtrlBtn: React.FC<{ onClick: () => void; title: string; children: React.ReactNode }> = ({ onClick, title, children }) => (
    <button onClick={onClick} title={title} className="p-2 text-muted-foreground hover:text-foreground transition-colors rounded-lg hover:bg-foreground/5">
        {children}
    </button>
);

// ── Main component ─────────────────────────────────────────────────────────────

const CodeReplayViewer: React.FC<CodeReplayViewerProps> = ({ replayLog, language, studentName, onClose }) => {
    const snapshots = replayLog.snapshots ?? [];
    const events    = replayLog.events   ?? [];
    const pastes    = replayLog.pastes   ?? [];
    const tabSwitches = replayLog.tab_switches ?? 0;
    const duration  = replayLog.duration_ms ?? (snapshots.length > 0 ? snapshots[snapshots.length - 1].t : 0);
    const lang      = toMonacoLang(language);

    // ── Playback state ────────────────────────────────────────────────────────
    const [currentTime, setCurrentTime] = useState(0);
    const [isPlaying, setIsPlaying]     = useState(false);
    const [speed, setSpeed]             = useState(1);
    const [currentCode, setCurrentCode] = useState(snapshots[0]?.c ?? '');
    const [pbSnapIdx, setPbSnapIdx]     = useState(0);

    // Editor ref for imperative updates (avoids React re-render flicker on rapid ticks)
    const editorRef = useRef<any>(null);

    const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const timeRef     = useRef(0);
    const speedRef    = useRef(1);
    useEffect(() => { speedRef.current = speed; }, [speed]);

    /**
     * Binary-search for the snapshot just before `t`, then interpolate
     * smoothly into the next snapshot based on how far between them `t` is.
     */
    const getCodeAtTime = useCallback((t: number) => {
        if (!snapshots.length) return { code: '', idx: 0 };
        let lo = 0, hi = snapshots.length - 1;
        while (lo < hi) {
            const mid = Math.ceil((lo + hi) / 2);
            if (snapshots[mid].t <= t) lo = mid; else hi = mid - 1;
        }
        const snapA = snapshots[lo];
        const snapB = snapshots[lo + 1];
        if (!snapB) return { code: snapA.c, idx: lo };

        const progress = (t - snapA.t) / (snapB.t - snapA.t);
        return { code: interpolateCode(snapA.c, snapB.c, progress), idx: lo };
    }, [snapshots]);

    useEffect(() => {
        const { code, idx } = getCodeAtTime(currentTime);
        // Use imperative setValue when available so Monaco skips React reconciliation,
        // preventing scroll-position jumps during fast playback.
        if (editorRef.current) {
            if (editorRef.current.getValue() !== code) {
                editorRef.current.setValue(code);
            }
        } else {
            setCurrentCode(code);
        }
        setPbSnapIdx(idx);
    }, [currentTime, getCodeAtTime]);

    useEffect(() => {
        if (!isPlaying) return;
        intervalRef.current = setInterval(() => {
            timeRef.current += TICK_MS * speedRef.current;
            if (timeRef.current >= duration) {
                timeRef.current = duration;
                setCurrentTime(duration);
                setIsPlaying(false);
            } else {
                setCurrentTime(Math.round(timeRef.current));
            }
        }, TICK_MS);
        return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
    }, [isPlaying, duration]);

    const togglePlay = useCallback(() => {
        if (currentTime >= duration) { timeRef.current = 0; setCurrentTime(0); }
        timeRef.current = currentTime;
        setIsPlaying(p => !p);
    }, [currentTime, duration]);

    const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
        const t = parseInt(e.target.value, 10);
        timeRef.current = t; setCurrentTime(t);
        if (isPlaying) { if (intervalRef.current) clearInterval(intervalRef.current); setIsPlaying(false); }
    };

    const skipFwd = useCallback(() => {
        const n = Math.min(currentTime + 5000, duration); timeRef.current = n; setCurrentTime(n);
    }, [currentTime, duration]);

    const skipBk = useCallback(() => {
        const p = Math.max(currentTime - 5000, 0); timeRef.current = p; setCurrentTime(p);
    }, [currentTime]);

    const cycleSpeed = () => {
        const i = SPEED_OPTIONS.indexOf(speed);
        setSpeed(SPEED_OPTIONS[(i + 1) % SPEED_OPTIONS.length]);
    };

    // ── Stats ─────────────────────────────────────────────────────────────────
    const totalInserted = events.reduce((s, e) => s + e.ins, 0);
    const totalDeleted  = events.reduce((s, e) => s + (e.del ?? 0), 0);
    const progress      = duration > 0 ? (currentTime / duration) * 100 : 0;

    // ── Keyboard shortcuts ────────────────────────────────────────────────────
    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            if (e.key === 'Escape') { onClose(); return; }
            if (e.key === ' ' || e.key === 'k') { e.preventDefault(); togglePlay(); }
            else if (e.key === 'ArrowRight') { e.preventDefault(); skipFwd(); }
            else if (e.key === 'ArrowLeft')  { e.preventDefault(); skipBk();  }
        };
        window.addEventListener('keydown', handler);
        return () => window.removeEventListener('keydown', handler);
    }, [togglePlay, skipFwd, skipBk, onClose]);

    const hasSuspiciousActivity = pastes.length > 0 || tabSwitches > 0;

    return (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-background/80 backdrop-blur-sm" onClick={onClose} />
            <div className="relative bg-card w-full max-w-6xl h-[92vh] rounded-2xl border border-border overflow-hidden z-10 shadow-2xl flex flex-col">

                {/* ── Header ──────────────────────────────────────────────── */}
                <div className="px-5 py-3 border-b border-border bg-foreground/[0.02] flex items-center justify-between shrink-0 gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                            <Film className="w-4 h-4 text-primary" />
                        </div>
                        <div className="min-w-0">
                            <h2 className="font-bold text-foreground text-sm leading-none">
                                Code Replay
                                {studentName && <span className="text-foreground/50 font-normal"> · {studentName}</span>}
                            </h2>
                            <p className="text-[10px] text-muted-foreground mt-0.5">
                                {snapshots.length} snapshots · {fmtTime(duration)} total · {language}
                            </p>
                        </div>
                    </div>

                    {/* Stats badges */}
                    <div className="hidden sm:flex items-center gap-2 shrink-0 flex-wrap justify-end">
                        <StatBadge icon={<Activity className="w-3 h-3" />} label={`+${totalInserted} chars`} color="emerald" title="Total characters inserted" />
                        <StatBadge icon={<Activity className="w-3 h-3" />} label={`-${totalDeleted} chars`}  color="red"     title="Total characters deleted" />
                        {pastes.length > 0 && (
                            <StatBadge icon={<Clipboard className="w-3 h-3" />} label={`${pastes.length} paste${pastes.length !== 1 ? 's' : ''}`} color="orange" title="Large paste events (100+ chars) detected" />
                        )}
                        {tabSwitches > 0 && (
                            <StatBadge icon={<AlertTriangle className="w-3 h-3" />} label={`${tabSwitches} tab switch${tabSwitches !== 1 ? 'es' : ''}`} color="yellow" title="Tab switches away from editor" />
                        )}
                    </div>

                    <button onClick={onClose} className="p-2 text-muted-foreground/40 hover:text-foreground transition-colors shrink-0">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* ── Monaco editor (full height) ───────────────────────── */}
                <div className="flex-1 overflow-hidden relative min-h-0">
                    <Editor
                        height="100%"
                        theme="vs-dark"
                        language={lang}
                        defaultValue={currentCode}
                        onMount={(editor) => {
                            editorRef.current = editor;
                            editor.setValue(currentCode);
                        }}
                        options={{
                            minimap: { enabled: false },
                            fontSize: 13,
                            readOnly: true,
                            scrollBeyondLastLine: false,
                            automaticLayout: true,
                            padding: { top: 16, bottom: 16 },
                            fontFamily: "'Fira Code','JetBrains Mono',monospace",
                            fontLigatures: true,
                            lineHeight: 22,
                            renderLineHighlight: 'gutter',
                            wordWrap: 'on',
                        }}
                    />
                    {/* Time overlay */}
                    <div className="absolute top-3 right-4 px-3 py-1.5 bg-black/60 border border-white/10 rounded-lg backdrop-blur-sm flex items-center gap-2">
                        <Clock className="w-3 h-3 text-white/50" />
                        <span className="text-xs font-mono text-white/70">{fmtTime(currentTime)}</span>
                        <span className="text-[10px] text-white/30">/ {fmtTime(duration)}</span>
                    </div>
                    {/* Snapshot badge */}
                    <div className="absolute bottom-3 right-4 px-3 py-1.5 bg-black/60 border border-white/10 rounded-lg backdrop-blur-sm">
                        <span className="text-[10px] text-white/40 font-medium">Snap {pbSnapIdx + 1}/{snapshots.length}</span>
                    </div>
                </div>

                {/* ── Video controls ────────────────────────────────────── */}
                <div className="px-5 py-3 bg-foreground/[0.02] border-t border-border shrink-0">
                    {/* Timeline */}
                    <div className="mb-3 relative h-5 flex items-center">
                        <div className="absolute inset-0 flex items-center pointer-events-none">
                            <div className="relative w-full h-1.5 bg-foreground/10 rounded-full overflow-hidden">
                                <div className="h-full bg-primary rounded-full transition-[width] duration-75" style={{ width: `${progress}%` }} />
                            </div>
                        </div>
                        {/* Snapshot tick markers */}
                        {snapshots.map((snap, i) => {
                            const pos = duration > 0 ? (snap.t / duration) * 100 : 0;
                            return (
                                <div key={i} className="absolute h-full flex items-center pointer-events-none" style={{ left: `${pos}%` }}>
                                    <div className="w-px h-3 bg-white/20" />
                                </div>
                            );
                        })}
                        {/* Paste event markers */}
                        {pastes.map((p, i) => {
                            const pos = duration > 0 ? (p.t / duration) * 100 : 0;
                            return (
                                <div
                                    key={i}
                                    title={`Paste: "${p.text.slice(0, 60)}${p.text.length > 60 ? '…' : ''}"`}
                                    className="absolute h-full flex items-center"
                                    style={{ left: `${pos}%` }}
                                >
                                    <div className="w-2.5 h-2.5 rounded-full bg-orange-400 border border-orange-300 shadow shadow-orange-400/50 -translate-x-1.5 cursor-help" />
                                </div>
                            );
                        })}
                        <input
                            type="range" min={0} max={duration} value={currentTime} onChange={handleSeek}
                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        />
                    </div>

                    {/* Buttons row */}
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                            <CtrlBtn onClick={skipBk} title="Back 5s (←)"><SkipBack className="w-4 h-4" /></CtrlBtn>
                            <button
                                onClick={togglePlay}
                                className="w-10 h-10 rounded-full bg-primary hover:brightness-110 text-white flex items-center justify-center shadow-lg shadow-primary/20 transition-all"
                                title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
                            >
                                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                            </button>
                            <CtrlBtn onClick={skipFwd} title="Forward 5s (→)"><SkipForward className="w-4 h-4" /></CtrlBtn>
                        </div>
                        <div className="flex items-center gap-3 text-xs text-muted-foreground">
                            <span className="font-mono">{fmtTime(currentTime)} / {fmtTime(duration)}</span>
                            <button
                                onClick={cycleSpeed}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-foreground/5 hover:bg-foreground/10 border border-border transition-colors font-medium"
                            >
                                <Gauge className="w-3 h-3" />{speed}×
                            </button>
                        </div>
                    </div>

                    {pastes.length > 0 && (
                        <div className="mt-2 flex items-center gap-1.5 text-[10px] text-orange-400/70">
                            <div className="w-2 h-2 rounded-full bg-orange-400 shrink-0" />
                            Orange markers = large paste events ({pastes.length} detected)
                        </div>
                    )}
                </div>

                {/* ── Suspicious activity banner ────────────────────────── */}
                {hasSuspiciousActivity && (
                    <div className="px-5 py-2.5 bg-orange-500/5 border-t border-orange-500/20 flex items-center gap-3 shrink-0">
                        <AlertTriangle className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                        <p className="text-[11px] text-orange-400/80">
                            Suspicious activity:
                            {pastes.length > 0 && ` ${pastes.length} large paste${pastes.length !== 1 ? 's' : ''} (100+ chars)`}
                            {pastes.length > 0 && tabSwitches > 0 && ','}
                            {tabSwitches > 0 && ` ${tabSwitches} tab switch${tabSwitches !== 1 ? 'es' : ''}`}.
                            {' '}Hover orange markers on the timeline to preview pasted text.
                        </p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default CodeReplayViewer;
