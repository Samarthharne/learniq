#!/usr/bin/env python3
"""
Stress test for the /execute endpoint of the Code Judge Engine.

Tests covered
─────────────
1. Baseline latency      – single sequential requests, one per language
2. Concurrency ramp-up   – 1 → 4 → 8 → 16 → 32 concurrent workers
3. Pool-saturation burst – fire (pool_size × 2) requests simultaneously
4. Sustained throughput  – max-concurrency workers for N seconds
5. Per-language breakdown – separate p95 / success-rate per language

Metrics reported
────────────────
• Requests sent / succeeded / failed / 503'd
• Throughput (req/s)
• Latency – min / mean / median / p90 / p95 / p99 / max
• Pool exhaustion rate  (% of requests that got 503)
• Error breakdown

Usage
─────
    python stress_test.py [BASE_URL]           # default http://localhost:5000
    python stress_test.py http://host:5000
"""

import sys, time, json, statistics, threading
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass, field
from typing import List, Optional
import urllib.request, urllib.error

# ── configuration ──────────────────────────────────────────────────────────────
BASE_URL        = sys.argv[1].rstrip("/") if len(sys.argv) > 1 else "http://localhost:5000"
RAMP_LEVELS     = [1, 4, 8, 16, 32]   # concurrent worker counts
REQUESTS_PER_LVL = 30                 # total requests at each ramp level
BURST_MULTIPLIER = 2                  # pool_size × N for saturation burst
SUSTAINED_SECS   = 20                 # duration for sustained-throughput phase
REQUEST_TIMEOUT  = 45                 # per-request timeout (s)

# ── payloads ───────────────────────────────────────────────────────────────────
PAYLOADS = {
    "python": {
        "sourceCode": (
            "import sys\n"
            "a, b = map(int, input().split())\n"
            "print(a + b)\n"
        ),
        "language": "python",
        "testCases": [
            {"input": "2 3",   "expectedOutput": "5"},
            {"input": "10 20", "expectedOutput": "30"},
        ],
    },
    "cpp": {
        "sourceCode": (
            '#include<iostream>\n'
            'using namespace std;\n'
            'int main(){int a,b;cin>>a>>b;cout<<a+b<<endl;return 0;}'
        ),
        "language": "cpp",
        "testCases": [
            {"input": "5 10", "expectedOutput": "15"},
            {"input": "1 99", "expectedOutput": "100"},
        ],
    },
    "java": {
        "sourceCode": (
            'import java.util.Scanner;\n'
            'public class Solution{'
            'public static void main(String[] a){'
            'Scanner s=new Scanner(System.in);'
            'System.out.println(s.nextInt()+s.nextInt());}}'
        ),
        "language": "java",
        "testCases": [
            {"input": "7 8",  "expectedOutput": "15"},
            {"input": "25 25","expectedOutput": "50"},
        ],
    },
}

# ── result data class ──────────────────────────────────────────────────────────
@dataclass
class Result:
    lang:        str
    status:      int
    latency_ms:  float
    passed:      Optional[int] = None
    total_tests: Optional[int] = None
    error:       Optional[str] = None

# ── helpers ────────────────────────────────────────────────────────────────────

def _post_json(url: str, payload: dict, timeout: int) -> tuple[int, dict]:
    body = json.dumps(payload).encode()
    req  = urllib.request.Request(
        url, data=body,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status, json.loads(resp.read())
    except urllib.error.HTTPError as e:
        return e.code, {}
    except Exception as exc:
        return -1, {"error": str(exc)}


def _get_json(url: str, timeout: int = 5) -> dict:
    try:
        with urllib.request.urlopen(url, timeout=timeout) as resp:
            return json.loads(resp.read())
    except Exception:
        return {}


def _execute(lang: str) -> Result:
    payload = PAYLOADS[lang]
    t0 = time.perf_counter()
    status, data = _post_json(f"{BASE_URL}/execute", payload, REQUEST_TIMEOUT)
    ms = (time.perf_counter() - t0) * 1000
    err = data.get("error") if isinstance(data, dict) else None
    passed = data.get("passedTests") if isinstance(data, dict) else None
    total  = data.get("totalTests")  if isinstance(data, dict) else None
    return Result(lang=lang, status=status, latency_ms=ms,
                  passed=passed, total_tests=total, error=err)


def _pct(vals: list, p: float) -> float:
    if not vals:
        return 0.0
    s = sorted(vals)
    idx = int(len(s) * p / 100)
    return s[min(idx, len(s) - 1)]


def _divider(char="─", width=70):
    print(char * width)


def _section(title: str):
    _divider("═")
    print(f"  {title}")
    _divider("═")


def _print_stats(label: str, results: List[Result], elapsed: Optional[float] = None):
    if not results:
        print(f"  {label}: no results")
        return

    lats      = [r.latency_ms for r in results]
    success   = [r for r in results if r.status == 200]
    fail_503  = [r for r in results if r.status == 503]
    fail_other= [r for r in results if r.status not in (200, 503)]
    errors    = [r for r in results if r.status == -1]

    total     = len(results)
    s_rate    = len(success) / total * 100
    rate_503  = len(fail_503) / total * 100
    throughput= total / elapsed if elapsed else None

    print(f"\n  ┌─ {label}")
    print(f"  │  Requests  : {total}  ✓ {len(success)}  ✗ {len(fail_503)+len(fail_other)+len(errors)}")
    print(f"  │  Success   : {s_rate:.1f}%   503-pool-full: {rate_503:.1f}%")
    if throughput is not None:
        print(f"  │  Throughput: {throughput:.2f} req/s  (over {elapsed:.1f}s)")
    print(f"  │  Latency (ms)")
    print(f"  │    min   {min(lats):>8.0f}")
    print(f"  │    mean  {statistics.mean(lats):>8.0f}")
    print(f"  │    median{statistics.median(lats):>8.0f}")
    print(f"  │    p90   {_pct(lats, 90):>8.0f}")
    print(f"  │    p95   {_pct(lats, 95):>8.0f}")
    print(f"  │    p99   {_pct(lats, 99):>8.0f}")
    print(f"  │    max   {max(lats):>8.0f}")
    if fail_other or errors:
        err_msgs = [r.error for r in fail_other + errors if r.error]
        counts: dict = {}
        for m in err_msgs:
            counts[m[:60]] = counts.get(m[:60], 0) + 1
        print(f"  │  Other errors:")
        for msg, cnt in counts.items():
            print(f"  │    [{cnt}x] {msg}")
    print(f"  └{'─'*45}")


# ── phases ─────────────────────────────────────────────────────────────────────

def phase_health() -> dict:
    _section("PHASE 0 — Health check & pool info")
    info = _get_json(f"{BASE_URL}/health")
    if not info:
        print("  ✗ Service unreachable. Is the API running?")
        sys.exit(1)
    print(f"  Status        : {info.get('status')}")
    print(f"  Pool size     : {info.get('pool_size')}")
    print(f"  Pool available: {info.get('pool_available')}")
    print(f"  Version       : {info.get('version')}")
    return info


def phase_baseline():
    _section("PHASE 1 — Baseline (sequential, 1 req / language)")
    for lang in PAYLOADS:
        r = _execute(lang)
        status_str = "✓ OK" if r.status == 200 else f"✗ {r.status}"
        print(f"  [{lang:<6}] {status_str}  {r.latency_ms:>7.0f} ms  "
              f"passed={r.passed}/{r.total_tests}  err={r.error}")


def phase_ramp(pool_size: int):
    _section("PHASE 2 — Concurrency ramp-up")
    langs = list(PAYLOADS.keys())
    for concurrency in RAMP_LEVELS:
        reqs = [langs[i % len(langs)] for i in range(REQUESTS_PER_LVL)]
        results: List[Result] = []
        t0 = time.perf_counter()
        with ThreadPoolExecutor(max_workers=concurrency) as ex:
            futures = [ex.submit(_execute, lang) for lang in reqs]
            for f in as_completed(futures):
                results.append(f.result())
        elapsed = time.perf_counter() - t0
        _print_stats(
            f"concurrency={concurrency}  (pool_size={pool_size})",
            results, elapsed,
        )


def phase_saturation_burst(pool_size: int):
    _section("PHASE 3 — Pool-saturation burst")
    burst = pool_size * BURST_MULTIPLIER
    langs  = list(PAYLOADS.keys())
    reqs   = [langs[i % len(langs)] for i in range(burst)]
    print(f"  Sending {burst} requests simultaneously (pool_size={pool_size})…")
    results: List[Result] = []
    t0 = time.perf_counter()
    with ThreadPoolExecutor(max_workers=burst) as ex:
        futures = [ex.submit(_execute, lang) for lang in reqs]
        for f in as_completed(futures):
            results.append(f.result())
    elapsed = time.perf_counter() - t0
    _print_stats(f"burst={burst}", results, elapsed)


def phase_sustained(pool_size: int):
    _section(f"PHASE 4 — Sustained throughput ({SUSTAINED_SECS}s)")
    concurrency = pool_size
    langs       = list(PAYLOADS.keys())
    results: List[Result] = []
    stop_event  = threading.Event()
    lock        = threading.Lock()
    counter     = [0]

    def worker():
        idx = 0
        while not stop_event.is_set():
            lang = langs[idx % len(langs)]
            idx += 1
            r = _execute(lang)
            with lock:
                results.append(r)
                counter[0] += 1

    print(f"  Running {concurrency} workers for {SUSTAINED_SECS}s…")
    threads = [threading.Thread(target=worker, daemon=True) for _ in range(concurrency)]
    t0 = time.perf_counter()
    for th in threads:
        th.start()
    time.sleep(SUSTAINED_SECS)
    stop_event.set()
    for th in threads:
        th.join(timeout=REQUEST_TIMEOUT + 5)
    elapsed = time.perf_counter() - t0
    _print_stats(f"sustained concurrency={concurrency}", results, elapsed)


def phase_per_language(pool_size: int):
    _section("PHASE 5 — Per-language breakdown (concurrency=pool_size)")
    concurrency = max(pool_size, 4)
    reqs_each   = max(REQUESTS_PER_LVL, 20)

    for lang in PAYLOADS:
        reqs    = [lang] * reqs_each
        results: List[Result] = []
        t0 = time.perf_counter()
        with ThreadPoolExecutor(max_workers=concurrency) as ex:
            futures = [ex.submit(_execute, lang) for lang in reqs]
            for f in as_completed(futures):
                results.append(f.result())
        elapsed = time.perf_counter() - t0
        _print_stats(f"language={lang}  n={reqs_each}", results, elapsed)


# ── main ───────────────────────────────────────────────────────────────────────

def main():
    print("\n" + "═" * 70)
    print("  CODE JUDGE ENGINE — STRESS TEST")
    print(f"  Target : {BASE_URL}")
    print(f"  Started: {time.strftime('%Y-%m-%d %H:%M:%S')}")
    print("═" * 70)

    health     = phase_health()
    pool_size  = int(health.get("pool_size", 8))

    phase_baseline()
    phase_ramp(pool_size)
    phase_saturation_burst(pool_size)
    phase_sustained(pool_size)
    phase_per_language(pool_size)

    _section("DONE")
    print(f"  Finished: {time.strftime('%Y-%m-%d %H:%M:%S')}")
    print()


if __name__ == "__main__":
    main()
