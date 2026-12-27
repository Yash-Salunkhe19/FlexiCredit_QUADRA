"""Run the full regression suite: every test file, spread over a few processes with a database each.

python scripts/run_tests.py          all tests
python scripts/run_tests.py --cov    all tests plus a coverage report
"""

import os
import pathlib
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

ROOT = pathlib.Path(__file__).resolve().parent.parent
COV = "--cov" in sys.argv
WORKERS = min(4, max(1, (os.cpu_count() or 2) - 1))  # leave one core free


def run(files: list[pathlib.Path]) -> tuple[list[pathlib.Path], int, str]:
    prefix = [sys.executable, "-m"] + (["coverage", "run", "--parallel-mode", "-m"] if COV else [])
    p = subprocess.run(
        [*prefix, "pytest", *map(str, files), "--tb=short", "--show-capture=no", "-W", "ignore::DeprecationWarning"],
        cwd=ROOT,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        env={**os.environ, "PYTHONIOENCODING": "utf-8"},
    )
    return files, p.returncode, p.stdout + p.stderr


def main() -> int:
    files = sorted((ROOT / "tests").glob("test_*.py"))
    groups = [g for g in (files[i::WORKERS] for i in range(WORKERS)) if g]
    if COV:
        subprocess.run([sys.executable, "-m", "coverage", "erase"], cwd=ROOT, check=True)
    failed, passed = False, 0
    with ThreadPoolExecutor(WORKERS) as pool:
        for group, code, output in pool.map(run, groups):
            failed |= code != 0
            lines = output.strip().splitlines()
            summary = lines[-1] if lines else "no output"
            passed += int(m[1]) if (m := re.search(r"(\d+) passed", summary)) else 0
            print(f"{'PASS' if code == 0 else 'FAIL'}  {', '.join(f.stem for f in group)}: {summary}")
            if code:
                print(output)
    if COV:
        subprocess.run([sys.executable, "-m", "coverage", "combine", "-q"], cwd=ROOT, check=True)
        subprocess.run([sys.executable, "-m", "coverage", "report", "--skip-covered"], cwd=ROOT, check=True)
    print(f"{'REGRESSION FAILED' if failed else 'ALL PASSED'}: {passed} tests passed in {len(files)} files")
    return int(failed)


if __name__ == "__main__":
    sys.exit(main())
