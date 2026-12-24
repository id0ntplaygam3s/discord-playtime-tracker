#!/usr/bin/env python3
"""Report-only config drift check.

Compares the three sources that must agree on environment-variable names:

  1. backend/app/core/config.py  - pydantic-settings aliases (what the app reads)
  2. .env.example                - the deployment template users copy
  3. docker-compose*.yml         - ${VAR} passthrough (what compose consumes)

Prints findings and always exits 0. This is a maintenance signal, not a CI
gate; wire it in only if the project ever wants it enforced.

Usage: python3 scripts/report-undocumented-config.py
"""

from __future__ import annotations

import re
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent

# Backend settings that exist for the test suite, not for deployment.
INTERNAL_KEYS = {"TESTING"}

CONFIG_ALIAS_RE = re.compile(r'Field\(([^)]*?)alias="([A-Z][A-Z0-9_]*)"')
ENV_LINE_RE = re.compile(r"^([A-Z][A-Z0-9_]*)=")
COMPOSE_VAR_RE = re.compile(r"\$\{([A-Z][A-Z0-9_]*)(:?-[^}]*)?\}")


def parse_config_aliases() -> dict[str, bool]:
    """Return {alias: required} for every Settings field in config.py."""
    text = (REPO_ROOT / "backend" / "app" / "core" / "config.py").read_text()
    return {alias: "default" not in args for args, alias in CONFIG_ALIAS_RE.findall(text)}


def parse_env_example() -> set[str]:
    text = (REPO_ROOT / ".env.example").read_text()
    return {m.group(1) for m in (ENV_LINE_RE.match(line) for line in text.splitlines()) if m}


def parse_compose_vars() -> tuple[dict[str, set[str]], set[str]]:
    """Return ({var: {compose files}}, {vars with an inline default})."""
    usage: dict[str, set[str]] = {}
    with_default: set[str] = set()
    for path in sorted(REPO_ROOT.glob("docker-compose*.yml")):
        for match in COMPOSE_VAR_RE.finditer(path.read_text()):
            name, default = match.group(1), match.group(2)
            usage.setdefault(name, set()).add(path.name)
            if default:
                with_default.add(name)
    return usage, with_default


def main() -> None:
    aliases = parse_config_aliases()
    env_keys = parse_env_example()
    compose_usage, compose_defaults = parse_compose_vars()

    findings: list[str] = []

    for name, required in sorted(aliases.items()):
        if name in INTERNAL_KEYS or name in env_keys:
            continue
        if required:
            findings.append(
                f"REQUIRED backend setting {name} is missing from .env.example "
                "(config.py has no default; copying the template and starting "
                "the stack fails at backend startup)"
            )
        elif name not in compose_usage:
            findings.append(
                f"backend setting {name} has a default but appears in neither "
                ".env.example nor any compose file (unreachable via compose)"
            )
        # With a default AND passed through compose: fine - documented in
        # docs/configuration.md, overridable via .env even if not templated.

    for name in sorted(env_keys - set(aliases) - set(compose_usage)):
        findings.append(
            f".env.example key {name} is read by neither the backend config "
            "nor any compose file (dead template key)"
        )

    for name in sorted(set(compose_usage) - env_keys - set(aliases)):
        if name in compose_defaults:
            continue
        findings.append(
            f"compose file(s) reference {name} with no inline default, but it "
            "is in neither .env.example nor the backend config"
        )

    compose_files = sorted(REPO_ROOT.glob("docker-compose*.yml"))
    files_with_vars = {f for names in compose_usage.values() for f in names}
    print("Config drift report (report-only; always exits 0)")
    print()
    print(
        f"Sources: config.py ({len(aliases)} settings), .env.example "
        f"({len(env_keys)} keys), docker-compose*.yml ({len(compose_usage)} vars "
        f"in {len(files_with_vars)} of {len(compose_files)} compose files)"
    )
    print()
    if findings:
        print(f"Findings ({len(findings)}):")
        for finding in findings:
            print(f"  - {finding}")
    else:
        print("No drift found.")


if __name__ == "__main__":
    main()
