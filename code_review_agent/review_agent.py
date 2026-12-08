"""Automated PR code review agent powered by the Google Antigravity Python SDK.

Runs in read-only mode (default-deny tool policy + git-only run_command hook),
loads the local `code-review-and-quality` skill, inspects branch changes via
`git diff <base>...HEAD`, and writes structured Markdown findings to
`code_review.md`.
"""

from __future__ import annotations

import asyncio
import os
import re
import shlex
import sys
from pathlib import Path
from typing import Literal

from google.antigravity import Agent, LocalAgentConfig, types
from google.antigravity.hooks import hooks, policy
from pydantic import BaseModel, Field

AGENT_DIR = Path(__file__).resolve().parent
REPO_ROOT = AGENT_DIR.parent
SKILLS_DIR = AGENT_DIR / "skills"

# Shell metacharacters / control characters forbidden in any run_command call.
_FORBIDDEN_SHELL_RE = re.compile(r"[;&|`$<>\r\n\0]")

# Read-only git subcommands permitted for code review inspection.
ALLOWED_GIT_SUBCOMMANDS: frozenset[str] = frozenset(
    {
        "diff",
        "log",
        "show",
        "status",
        "rev-parse",
        "merge-base",
        "ls-files",
    }
)

# Global flags permitted before the git subcommand (all others, such as -c,
# --config-env, --exec-path, --git-dir, --work-tree, -C, are blocked).
ALLOWED_GLOBAL_GIT_FLAGS: frozenset[str] = frozenset({"--no-pager"})

# Dangerous flags blocked on any permitted git subcommand (prevent external
# command execution or writing output files).
FORBIDDEN_GIT_FLAGS: frozenset[str] = frozenset(
    {
        "-o",
        "--output",
        "--no-index",
        "--ext-diff",
        "--textconv",
        "--exec",
        "--upload-pack",
        "--receive-pack",
        "--config-env",
    }
)

_SAFE_REF_RE = re.compile(r"^[A-Za-z0-9._/\-]+$")


class ReviewFinding(BaseModel):
    severity: Literal["critical", "high", "medium", "low", "nit"] = Field(
        description="Severity of the finding."
    )
    category: Literal[
        "bug", "security", "performance", "accessibility", "maintainability", "style"
    ] = Field(description="Primary category of the finding.")
    file: str = Field(description="Repository-relative file path.")
    line: str = Field(
        default="",
        description="Line number or range (e.g. '42' or '42-50'), or empty if file-level.",
    )
    title: str = Field(description="Short summary of the issue.")
    details: str = Field(description="Clear explanation of why this is a problem.")
    suggestion: str = Field(description="Concrete, actionable fix recommendation.")


class CodeReviewReport(BaseModel):
    verdict: Literal["approve", "comment", "request_changes"] = Field(
        description="Overall review verdict."
    )
    summary: str = Field(description="Concise high-level summary of the changes reviewed.")
    findings: list[ReviewFinding] = Field(
        default_factory=list,
        description="Actionable issues ordered from highest to lowest severity.",
    )
    positive_highlights: list[str] = Field(
        default_factory=list,
        description="Brief callouts of well-implemented aspects of the change.",
    )


def validate_git_command(command: str) -> tuple[bool, str]:
    """Return (allowed, reason) for a shell command, allowing only read-only git."""
    if not isinstance(command, str) or not command.strip():
        return False, "Empty or non-string command is not allowed."

    if _FORBIDDEN_SHELL_RE.search(command):
        return (
            False,
            "Shell metacharacters (;, &, |, `, $, <, >, newlines, NUL) are forbidden.",
        )

    try:
        tokens = shlex.split(command, posix=True)
    except ValueError as exc:
        return False, f"Malformed command quoting: {exc}"

    if not tokens or tokens[0] != "git":
        return False, "Only bare `git` commands are permitted."

    idx = 1
    while idx < len(tokens) and tokens[idx].startswith("-"):
        flag = tokens[idx]
        if flag not in ALLOWED_GLOBAL_GIT_FLAGS:
            return False, f"Global git flag `{flag}` is not permitted."
        idx += 1

    if idx >= len(tokens):
        return False, "Missing git subcommand."

    subcommand = tokens[idx]
    if subcommand not in ALLOWED_GIT_SUBCOMMANDS:
        return (
            False,
            f"Git subcommand `{subcommand}` is not permitted; allowed: "
            + ", ".join(sorted(ALLOWED_GIT_SUBCOMMANDS)),
        )

    for arg in tokens[idx + 1 :]:
        if arg == "--":
            break
        flag_name = arg.split("=", 1)[0]
        if flag_name in FORBIDDEN_GIT_FLAGS or arg.startswith("-o"):
            return False, f"Git flag `{arg}` is not permitted."

    return True, ""


def _extract_command(args: dict[str, object]) -> str | None:
    for key in ("command_line", "CommandLine", "command"):
        value = args.get(key)
        if isinstance(value, str):
            return value
    return None


@hooks.pre_tool_call_decide
async def git_only_run_command_hook(data: types.ToolCall) -> types.HookResult:
    """Allow `run_command` only for validated read-only `git` invocations."""
    tool_name = (
        data.name.value if isinstance(data.name, types.BuiltinTools) else str(data.name)
    )
    if tool_name != types.BuiltinTools.RUN_COMMAND.value:
        return types.HookResult(allow=True)

    cmd = _extract_command(data.args or {})
    if cmd is None:
        return types.HookResult(
            allow=False,
            message="Blocked run_command: missing command_line argument.",
        )

    allowed, reason = validate_git_command(cmd)
    if not allowed:
        return types.HookResult(allow=False, message=f"Blocked run_command: {reason}")
    return types.HookResult(allow=True)


DEFAULT_REVIEW_MODEL = "gemini-2.5-flash"


def build_agent_config(
    api_key: str,
    workspace: Path = REPO_ROOT,
    model: str | None = None,
) -> LocalAgentConfig:
    """Construct the read-only LocalAgentConfig with default-deny policies."""
    policies = [
        policy.deny_all(),
        policy.allow(types.BuiltinTools.LIST_DIR.value),
        policy.allow(types.BuiltinTools.SEARCH_DIR.value),
        policy.allow(types.BuiltinTools.FIND_FILE.value),
        policy.allow(types.BuiltinTools.VIEW_FILE.value),
        policy.allow(types.BuiltinTools.RUN_COMMAND.value),
        policy.allow(types.BuiltinTools.FINISH.value),
    ]

    selected_model = (
        model or os.environ.get("REVIEW_MODEL") or DEFAULT_REVIEW_MODEL
    ).strip()

    return LocalAgentConfig(
        api_key=api_key,
        model=selected_model,
        workspaces=[str(workspace)],
        skills_paths=[str(SKILLS_DIR)],
        policies=policies,
        hooks=[git_only_run_command_hook],
        response_schema=CodeReviewReport,
        retry_config=types.RetryConfig(
            api_retry=types.ModelAPIRetryConfig(
                max_retries=5,
                initial_sleep_duration_ms=10000,
                exponential_multiplier=2.0,
                jitter_range=0.2,
            )
        ),
        system_instructions=(
            "You are an automated, read-only code review agent. "
            "Follow the `code-review-and-quality` skill loaded in your skills directory. "
            "Inspect only the diff for the current branch against the base branch using "
            "read-only `git` commands (`git diff`, `git log`, `git show`) and file reading tools. "
            "Be token- and turn-efficient: inspect `git diff --stat` and the filtered `git diff` "
            "(excluding lockfiles and vendored skill docs), do not read lockfiles or vendored "
            "third-party skill reference files, and keep tool calls minimal. "
            "Cite exact file paths and line numbers for every finding. "
            "Do not fabricate issues; if no material issues exist, return an empty findings list "
            "and verdict='approve'."
        ),
    )


def resolve_base_ref() -> str:
    """Resolve the base branch ref from BASE_REF / GITHUB_BASE_REF, defaulting to `main`."""
    raw = (os.environ.get("BASE_REF") or os.environ.get("GITHUB_BASE_REF") or "main").strip()
    if not raw or not _SAFE_REF_RE.match(raw) or ".." in raw or raw.startswith("-"):
        raise ValueError(f"Unsafe BASE_REF value: {raw!r}")
    return raw


def format_review_markdown(report: CodeReviewReport, base_ref: str) -> str:
    """Render a CodeReviewReport into clean GitHub-flavored Markdown."""
    verdict_badge = {
        "approve": "Approve",
        "comment": "Comment",
        "request_changes": "Request Changes",
    }[report.verdict]

    severity_order = {"critical": 0, "high": 1, "medium": 2, "low": 3, "nit": 4}
    sorted_findings = sorted(
        report.findings, key=lambda item: severity_order.get(item.severity, 99)
    )

    lines: list[str] = [
        "## Automated Code Review (Antigravity)",
        "",
        f"**Base Ref:** `{base_ref}` | **Verdict:** `{verdict_badge}` | **Findings:** {len(sorted_findings)}",
        "",
        "### Summary",
        report.summary.strip(),
        "",
    ]

    if sorted_findings:
        lines.append("### Findings")
        lines.append("")
        for idx, finding in enumerate(sorted_findings, start=1):
            location = f"`{finding.file}:{finding.line}`" if finding.line else f"`{finding.file}`"
            lines.append(
                f"{idx}. **[{finding.severity.upper()}] ({finding.category}) {finding.title}** — {location}"
            )
            lines.append(f"   - **Issue:** {finding.details.strip()}")
            lines.append(f"   - **Suggestion:** {finding.suggestion.strip()}")
        lines.append("")
    else:
        lines.append("### Findings")
        lines.append("")
        lines.append("No material issues found in the branch diff.")
        lines.append("")

    if report.positive_highlights:
        lines.append("### Highlights")
        lines.append("")
        for item in report.positive_highlights:
            lines.append(f"- {item.strip()}")
        lines.append("")

    return "\n".join(lines).rstrip() + "\n"


async def run_review() -> Path:
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError(
            "GEMINI_API_KEY environment variable is not set. "
            "Export GEMINI_API_KEY before running review_agent.py."
        )

    base_ref = resolve_base_ref()
    output_path = Path(
        os.environ.get("OUTPUT_PATH", str(REPO_ROOT / "code_review.md"))
    ).resolve()

    config = build_agent_config(api_key=api_key, workspace=REPO_ROOT)
    diff_excludes = (
        "-- ':(exclude)*.lock' ':(exclude)*-lock.*' ':(exclude)code_review_agent/skills/*'"
    )
    prompt = (
        f"Review the changes on the current branch relative to `{base_ref}`.\n"
        f"1. First run `git diff --stat origin/{base_ref}...HEAD` and `git log --oneline origin/{base_ref}..HEAD` "
        f"(omit `origin/` if unavailable) to see the changed files and commits.\n"
        f"2. Run the filtered diff excluding lockfiles and vendored skills:\n"
        f"   `git diff origin/{base_ref}...HEAD {diff_excludes}`\n"
        "3. Do NOT read lockfiles (`*.lock`, `*-lock.*`) or vendored skill docs (`code_review_agent/skills/*`). "
        "Only read surrounding context in changed source/workflow files if strictly needed to verify a finding. "
        "Keep total tool calls minimal (aim for 2-4 calls).\n"
        "4. Apply the `code-review-and-quality` skill (bugs, security, performance, maintainability, accessibility) "
        "and return a structured CodeReviewReport with exact file paths and line numbers."
    )

    async with Agent(config) as agent:
        response = await agent.chat(prompt)
        structured = await response.structured_output()
        if isinstance(structured, CodeReviewReport):
            report = structured
        elif isinstance(structured, dict):
            report = CodeReviewReport.model_validate(structured)
        else:
            raw_text = (await response.text()).strip()
            report = CodeReviewReport(
                verdict="comment",
                summary=raw_text or "Review completed without structured output.",
            )

    markdown = format_review_markdown(report, base_ref=base_ref)
    output_path.write_text(markdown, encoding="utf-8")
    return output_path


def main() -> int:
    try:
        out = asyncio.run(run_review())
    except Exception as exc:
        print(f"Code review failed: {exc}", file=sys.stderr)
        return 1
    print(f"Wrote code review report to {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
