#!/usr/bin/env python3
"""Test script for Code Judge Engine"""
import requests, json, sys

BASE = "http://localhost:5000"


def _run(name, payload=None, method='post', expected_check=None):
    print(f"\n🔍 Testing {name}...")
    try:
        url = f"{BASE}/{'health' if method == 'get' else 'execute'}"
        resp = getattr(requests, method)(url, **({"json": payload, "timeout": 15} if payload else {"timeout": 5}))
        result = resp.json()
        if expected_check and expected_check(result):
            print(f"✅ {name} passed")
            return True
        elif not expected_check:
            print(f"✅ {name} passed")
            return True
        else:
            print(f"❌ {name} failed")
            print(json.dumps(result, indent=2))
            return False
    except Exception as e:
        print(f"❌ {name} error: {e}")
        return False


def main():
    print("=" * 60 + "\nCode Judge Engine - Test Suite\n" + "=" * 60)

    tests = [
        ("Health check", None, 'get',
         lambda r: r.get("status") == "healthy"),

        ("Python addition", {
            "sourceCode": "x,y=map(int,input().split())\nprint(x+y)",
            "language": "python",
            "testCases": [{"input": "2 3", "expectedOutput": "5"},
                          {"input": "10 5", "expectedOutput": "15"},
                          {"input": "100 200", "expectedOutput": "300"}]},
         'post', lambda r: r.get("passedTests") == 3),

        ("C++ addition", {
            "sourceCode": '#include<iostream>\nusing namespace std;\nint main(){int a,b;cin>>a>>b;cout<<a+b<<endl;return 0;}',
            "language": "cpp",
            "testCases": [{"input": "5 10", "expectedOutput": "15"},
                          {"input": "100 50", "expectedOutput": "150"}]},
         'post', lambda r: r.get("passedTests") == 2),

        ("Java addition", {
            "sourceCode": 'import java.util.Scanner;\npublic class Solution{public static void main(String[] a){Scanner s=new Scanner(System.in);System.out.println(s.nextInt()+s.nextInt());}}',
            "language": "java",
            "testCases": [{"input": "7 8", "expectedOutput": "15"},
                          {"input": "25 25", "expectedOutput": "50"}]},
         'post', lambda r: r.get("passedTests") == 2),

        ("Compilation error", {
            "sourceCode": '#include<iostream>\nint main(){std::cout<<"Hello<<std::endl;return 0;}',
            "language": "cpp",
            "testCases": [{"input": "", "expectedOutput": "Hello"}]},
         'post', lambda r: "compilationError" in r and r.get("passedTests") == 0),

        ("Timeout", {
            "sourceCode": "while True:\n    pass",
            "language": "python",
            "testCases": [{"input": "", "expectedOutput": ""}]},
         'post', lambda r: r.get("results", [{}])[0].get("status") == "Time Limit Exceeded"),

        ("Runtime error", {
            "sourceCode": "x=int(input())\nprint(10/x)",
            "language": "python",
            "testCases": [{"input": "0", "expectedOutput": "error"}]},
         'post', lambda r: r.get("results", [{}])[0].get("status") == "Runtime Error"),

        ("Wrong output", {
            "sourceCode": "x,y=map(int,input().split())\nprint(x-y)",
            "language": "python",
            "testCases": [{"input": "5 3", "expectedOutput": "8"}]},
         'post', lambda r: r.get("results", [{}])[0].get("status") in ("Failed", "Wrong Answer") and r.get("passedTests") == 0),
    ]

    passed = sum(1 for name, payload, method, check in tests if _run(name, payload, method, check))
    failed = len(tests) - passed

    print(f"\n{'=' * 60}\nResults: {passed} passed, {failed} failed\n{'=' * 60}")
    print("✅ All tests passed!" if failed == 0 else "❌ Some tests failed.")
    sys.exit(0 if failed == 0 else 1)


if __name__ == "__main__":
    main()
