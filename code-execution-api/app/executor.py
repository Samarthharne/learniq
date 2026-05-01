"""
Code Executor Module

This module provides secure execution of user-submitted code in multiple languages (C++, Java, Python).
It handles:
- Code compilation for compiled languages (C++, Java)
- Code execution with input/output handling
- Resource limits (memory, CPU time, execution time)
- Test case validation against expected outputs
- Error detection (compilation errors, runtime errors, memory/time limits, wrong answers)

The executor runs code in an isolated /tmp/run directory with strict resource constraints to prevent
resource exhaustion and malicious behavior.
"""

import subprocess, json, re, resource, signal as _signal, shutil, sys, os
from pathlib import Path

# Execution timeout for running user code (seconds)
EXEC_TIMEOUT = int(os.getenv("EXEC_TIMEOUT", "2"))

# Compilation timeout for compiling user code (seconds)
COMPILE_TIMEOUT = int(os.getenv("COMPILE_TIMEOUT", "10"))

# Default memory limit for user code execution (256 MB)
MEM_LIMIT = int(os.getenv("DEFAULT_MEM_LIMIT", "256")) * 1024 * 1024

# Language configuration dictionary - defines how to handle each supported language
LANG_CFG = {
    "cpp":    {
        "ext": ".cpp",  # File extension
        "compile": lambda s, b: ["g++", "-o", b, s, "-std=c++17", "-Wall", "-O2"],  # Compilation command
        "run": lambda b: [b],  # Command to run compiled binary
        "compiled": True  # Whether this language requires compilation
    },
    "java":   {
        "ext": ".java",  # File extension
        "compile": lambda s, b: ["javac", s],  # Compilation command (produces .class files)
        "run": lambda cn: ["java", "-Xmx256m", "-Xms64m", "-XX:+UseSerialGC", cn],  # Run with memory limits
        "compiled": True
    },
    "python": {
        "ext": ".py",  # File extension
        "compile": None,  # No compilation needed
        "run": lambda s: ["python3", s],  # Direct execution
        "compiled": False
    },
}

# Common error message patterns indicating memory limit exceeded
MEM_ERRORS = ('memoryerror', 'bad_alloc', 'cannot allocate memory', 'out of memory', 'std::bad_alloc')


def _norm(s):
    """
    Normalize output string for comparison with expected output.

    Removes trailing whitespace from each line and trailing blank lines.
    This allows for lenient comparison of outputs even if they have extra
    whitespace differences.

    Args:
        s (str): The output string to normalize (can be None or empty)

    Returns:
        str: Normalized string with stripped lines and no trailing blank lines

    Example:
        _norm("hello  \\nworld\\n\\n") -> "hello\\nworld"
    """
    if not s: return ""
    lines = [l.rstrip() for l in s.split('\n')]
    while lines and lines[-1] == '': lines.pop()
    return '\n'.join(lines)


def _limiter(mem):
    """
    Create a resource limiter function for subprocess preexecution.

    Returns a function that sets memory and CPU time limits on the subprocess.
    This is used as the preexec_fn in subprocess.Popen to restrict resource usage.

    Resource limits set:
    - RLIMIT_AS (address space): Maximum memory the process can use
    - RLIMIT_CPU: Maximum CPU time (seconds) before SIGXCPU is sent

    Args:
        mem (int): Maximum memory in bytes that the subprocess can use

    Returns:
        callable: A function that can be passed as preexec_fn to subprocess.Popen
                  This function sets the resource limits when called

    Note:
        - Silently ignores failures to set limits (some systems may not support these)
        - CPU limit is hardcoded to 5 seconds
        - Only works on UNIX systems (not Windows)
    """
    def fn():
        try: resource.setrlimit(resource.RLIMIT_AS, (mem, mem))
        except: pass
        try: resource.setrlimit(resource.RLIMIT_CPU, (5, 5))
        except: pass
    return fn


def _exec(cmd, inp, timeout, cwd=None, preexec_fn=None):
    """
    Execute a command as a subprocess with input/output handling and timeout.

    Spawns a subprocess to run the given command, passes input via stdin,
    and captures stdout and stderr. Enforces a timeout to prevent infinite loops.

    Args:
        cmd (list): Command and arguments as a list (e.g., ["python3", "script.py"])
        inp (str): Input to send via stdin to the subprocess
        timeout (int): Maximum seconds to wait for subprocess completion
        cwd (str, optional): Working directory for the subprocess. Defaults to None (current dir)
        preexec_fn (callable, optional): Function to run in child process before exec (UNIX only).
                                         Used here for setting resource limits. Defaults to None

    Returns:
        tuple: (stdout, stderr, timed_out, returncode)
            - stdout (str): Standard output from the process (empty string on timeout/error)
            - stderr (str): Standard error from the process (error message if subprocess fails)
            - timed_out (bool): True if execution exceeded timeout, False otherwise
            - returncode (int): Process exit code, -1 if exception or timeout occurred

    Example:
        out, err, timed, rc = _exec(["python3", "test.py"], "5", 2)
        if timed:
            print("Program timed out!")
    """
    try:
        p = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                             stderr=subprocess.PIPE, text=True, cwd=cwd, preexec_fn=preexec_fn)
        try:
            out, err = p.communicate(input=inp, timeout=timeout)
            return out, err, False, p.returncode
        except subprocess.TimeoutExpired:
            p.kill(); return "", "Time Limit Exceeded", True, -1
    except Exception as e:
        return "", str(e), False, -1


def main():
    """
    Main execution engine - orchestrates the entire code execution workflow.

    Workflow:
    1. Read JSON input from stdin containing source code, language, and test cases
    2. Validate language is supported (C++, Java, or Python)
    3. Create isolated /tmp/run directory for execution
    4. Save source code to file with appropriate extension
    5. Compile if necessary (C++ and Java)
    6. Run code against each test case with strict resource limits
    7. Compare actual output against expected output
    8. Output JSON with results for all test cases

    Input JSON format:
    {
        "sourceCode" or "code": "source code as string",
        "language": "cpp|java|python",
        "testCases" or "test_cases": [
            {"input": "input line", "expectedOutput" or "expected_output": "expected line"},
            ...
        ],
        "memory_limit": optional int (32-1024 MB, default 256),
        "strictOutput": optional bool (default false - uses normalized comparison like LeetCode)
    }

    Output JSON format:
    {
        "totalTests": int,
        "passedTests": int,
        "results": [
            {
                "testCase": int,
                "status": "Accepted|Wrong Answer|Time Limit Exceeded|Memory Limit Exceeded|Runtime Error",
                "verdict": same as status,
                "expected": "expected output",
                "actual": "actual output",
                "output": "actual output",
                "error": null or error message
            },
            ...
        ]
    }

    Error cases:
    - Invalid input: Returns {"error": "No input data"}
    - Unsupported language: Returns {"error": "Unsupported language: xyz"}
    - Compilation error: Returns {"compilationError": "...", "results": [], "passedTests": 0, ...}
    - Runtime errors handled per test case in results

    Resource limits per test case:
    - Execution time: 2 seconds (EXEC_TIMEOUT)
    - CPU time: 5 seconds (set via _limiter)
    - Memory: User-specified or 256 MB default
    """
    try:
        # Step 1: Parse input JSON from stdin
        raw = sys.stdin.read()
        if not raw:
            print(json.dumps({"error": "No input data"})); return
        data = json.loads(raw)
        source = data.get("sourceCode") or data.get("code")
        lang = data.get("language", "").lower()
        tests = data.get("testCases") or data.get("test_cases", [])

        # Parse memory limit (clamp between 32 MB and 1024 MB)
        mem_mb = max(32, min(int(data.get("memory_limit", 256)), 1024))
        mem = mem_mb * 1024 * 1024

        # Parse output comparison mode (default: normalized like LeetCode)
        strict_output = data.get("strictOutput", False)

        # Step 2: Validate language is supported
        if lang not in LANG_CFG:
            print(json.dumps({"error": f"Unsupported language: {lang}"})); return

        # Step 3: Get language configuration
        cfg = LANG_CFG[lang]

        # Step 4: Setup isolated execution directory
        work = Path("/tmp/run")
        # Clear contents without removing the tmpfs mount point itself
        if work.exists():
            for item in work.iterdir():
                if item.is_dir():
                    shutil.rmtree(item)
                else:
                    item.unlink()
        else:
            work.mkdir(parents=True, exist_ok=True)

        # Step 5: Determine source file name
        # For Java, extract the class name from the source code (must match filename)
        if lang == "java":
            m = re.search(r'public\s+class\s+(\w+)', source)
            cname = m.group(1) if m else "Solution"
            src_file = f"{cname}.java"
        else:
            cname = None
            src_file = f"solution{cfg['ext']}"

        # Step 6: Write source code to file
        src_path = work / src_file
        bin_path = work / "solution"  # Output binary path for compiled languages
        src_path.write_text(source)

        # Step 7: Compile if necessary (C++ and Java)
        if cfg["compiled"]:
            r = subprocess.run(cfg["compile"](str(src_path), str(bin_path)),
                               capture_output=True, text=True, timeout=COMPILE_TIMEOUT, cwd=str(work))
            if r.returncode != 0:
                # Compilation failed - return error without running tests
                print(json.dumps({"compilationError": r.stderr.strip() or "Compilation failed",
                    "results": [], "passedTests": 0, "totalTests": len(tests)})); return

        # Step 8: Prepare execution command
        # For Java, pass the class name; for compiled languages pass binary path; for Python pass source path
        run_cmd = cfg["run"](cname if lang == "java" else
                             (str(bin_path) if cfg["compiled"] else str(src_path)))

        # Create resource limiter (not for Java as JVM manages its own resources)
        limiter = _limiter(mem) if lang != "java" else None
        results, passed = [], 0

        # Step 9: Execute against each test case
        for i, tc in enumerate(tests, 1):
            # Run the program with test input and capture output
            out, err, timed_out, rc = _exec(run_cmd, tc["input"], EXEC_TIMEOUT,
                                             cwd=str(work), preexec_fn=limiter)

            # Step 10: Determine test result status
            status, error = "Accepted", None
            if timed_out:
                # Program exceeded execution timeout
                status, error = "Time Limit Exceeded", "Execution exceeded time limit"
            elif rc == -_signal.SIGXCPU:
                # Process killed due to CPU time limit
                status, error = "CPU Limit Exceeded", "CPU time limit exceeded"
            elif rc in (-_signal.SIGKILL, 137):
                # Process killed due to memory limit (signal 9 or exit code 137)
                status, error = "Memory Limit Exceeded", "Memory limit exceeded"
            elif rc != 0:
                # Non-zero exit code (runtime error)
                if any(x in (err or '').lower() for x in MEM_ERRORS):
                    status, error = "Memory Limit Exceeded", "Memory limit exceeded"
                else:
                    status, error = "Runtime Error", err.strip() or "Non-zero exit"

            # Step 11: Compare output with expected (if no other errors)
            expected = tc.get("expectedOutput") or tc.get("expected_output", "")
            if status == "Accepted":
                actual_cmp = out if strict_output else _norm(out)
                expected_cmp = expected if strict_output else _norm(expected)
                if actual_cmp != expected_cmp:
                    status = "Wrong Answer"

            # Count passed tests
            if status == "Accepted": passed += 1

            # Store result for this test case
            results.append({"testCase": i, "status": status, "verdict": status,
                "expected": expected, "actual": out.rstrip('\n'),
                "output": out.rstrip('\n'), "error": error})

        # Step 12: Output final results
        print(json.dumps({"totalTests": len(tests), "passedTests": passed, "results": results}))
    except Exception as e:
        # Catch any unexpected errors and return error response
        print(json.dumps({"error": str(e)}))

if __name__ == "__main__":
    main()
