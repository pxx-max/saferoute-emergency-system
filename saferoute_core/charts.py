"""Matplotlib chart rendering (headless ``Agg`` backend).

Each ``*_chart`` function returns raw PNG bytes; :func:`render_all_charts`
returns base64 strings for the ``/api/analytics/charts`` endpoint.
"""

from __future__ import annotations

import base64
import io
import os
import tempfile
from typing import Any, Callable

# Matplotlib needs a writable config/cache dir; on Vercel only /tmp is writable.
os.environ.setdefault("MPLCONFIGDIR", os.path.join(tempfile.gettempdir(), "saferoute_mpl"))

import matplotlib  # noqa: E402

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402

from . import analytics  # noqa: E402

BG = "#0b1220"
PANEL = "#111a2e"
GRID = "#24324f"
TEXT = "#e2e8f0"
MUTED = "#94a3b8"
SEVERITY_COLORS = {"Critical": "#ef4444", "High": "#f97316", "Medium": "#f59e0b", "Low": "#10b981"}
ACCENT = ["#38bdf8", "#818cf8", "#f472b6", "#34d399", "#fbbf24", "#fb7185", "#a78bfa", "#2dd4bf"]


def _figure(width: float = 7.0, height: float = 4.0) -> tuple[Any, Any]:
    fig, ax = plt.subplots(figsize=(width, height), dpi=110)
    fig.patch.set_facecolor(BG)
    ax.set_facecolor(PANEL)
    for spine in ax.spines.values():
        spine.set_color(GRID)
    ax.tick_params(colors=MUTED, labelsize=9)
    ax.grid(axis="x", color=GRID, linestyle="--", linewidth=0.6, alpha=0.8)
    ax.set_axisbelow(True)
    return fig, ax


def _finish(fig: Any, ax: Any, title: str, xlabel: str = "", ylabel: str = "") -> bytes:
    ax.set_title(title, color=TEXT, fontsize=12, fontweight="bold", loc="left", pad=12)
    ax.set_xlabel(xlabel, color=MUTED, fontsize=9)
    ax.set_ylabel(ylabel, color=MUTED, fontsize=9)
    fig.tight_layout()
    buffer = io.BytesIO()
    fig.savefig(buffer, format="png", facecolor=fig.get_facecolor())
    plt.close(fig)
    return buffer.getvalue()


def _empty(ax: Any, message: str = "No data yet") -> None:
    ax.text(0.5, 0.5, message, ha="center", va="center", color=MUTED, fontsize=11, transform=ax.transAxes)
    ax.set_xticks([])
    ax.set_yticks([])


def top_types_chart(incidents: list[Any]) -> bytes:
    """Horizontal bar chart of incident-type frequency (top 3 highlighted)."""
    counts = analytics.frequency_count(map(lambda i: analytics._f(i, "incident_type"), incidents))
    ranked = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))
    fig, ax = _figure()
    if not ranked:
        _empty(ax)
    else:
        labels, values = zip(*ranked)
        colors = ["#ef4444" if idx < 3 else "#334155" for idx in range(len(labels))]
        bars = ax.barh(labels[::-1], values[::-1], color=colors[::-1], edgecolor=BG)
        ax.bar_label(bars, padding=4, color=TEXT, fontsize=9)
        ax.set_xlim(0, max(values) * 1.18)
    return _finish(fig, ax, "Incident Types — Top 3 highlighted", "Reports")


def area_frequency_chart(incidents: list[Any]) -> bytes:
    """Bar chart of incidents per area (hotspots)."""
    rows = analytics.area_frequency(incidents)
    fig, ax = _figure()
    ax.grid(axis="y", color=GRID, linestyle="--", linewidth=0.6, alpha=0.8)
    ax.grid(axis="x", visible=False)
    if not rows:
        _empty(ax)
    else:
        labels = [r["area"] for r in rows]
        values = np.array([r["count"] for r in rows])
        colors = [ACCENT[i % len(ACCENT)] for i in range(len(labels))]
        bars = ax.bar(labels, values, color=colors, edgecolor=BG)
        ax.bar_label(bars, labels=[f"{r['count']} ({r['percentage']:.0f}%)" for r in rows], padding=3, color=TEXT, fontsize=8)
        ax.set_ylim(0, values.max() * 1.25)
        plt.setp(ax.get_xticklabels(), rotation=20, ha="right")
    return _finish(fig, ax, "Incident Hotspots by Area", "", "Incidents")


def response_time_chart(incidents: list[Any]) -> bytes:
    """Histogram of resolution times with mean / median markers (NumPy stats)."""
    resolved = [i for i in incidents if analytics._f(i, "status") == "Resolved"]
    times = np.array(analytics.extract_resolution_times(resolved), dtype=float)
    fig, ax = _figure()
    ax.grid(axis="y", color=GRID, linestyle="--", linewidth=0.6, alpha=0.8)
    if times.size == 0:
        _empty(ax, "No resolved incidents yet")
    else:
        bins = min(10, max(3, int(np.sqrt(times.size)) + 2))
        ax.hist(times, bins=bins, color="#38bdf8", edgecolor=BG, alpha=0.9)
        mean, median = float(np.mean(times)), float(np.median(times))
        ax.axvline(mean, color="#f97316", linestyle="--", linewidth=1.6, label=f"Mean {mean:.1f} min")
        ax.axvline(median, color="#10b981", linestyle=":", linewidth=1.6, label=f"Median {median:.1f} min")
        legend = ax.legend(facecolor=PANEL, edgecolor=GRID, fontsize=8)
        for text in legend.get_texts():
            text.set_color(TEXT)
    return _finish(fig, ax, "Resolution Time Distribution", "Minutes to resolve", "Incidents")


def severity_chart(incidents: list[Any]) -> bytes:
    """Severity breakdown bar chart (Critical=red, High=orange, Medium=amber, Low=emerald)."""
    breakdown = analytics.severity_breakdown(incidents)
    fig, ax = _figure(6.0, 3.6)
    ax.grid(axis="y", color=GRID, linestyle="--", linewidth=0.6, alpha=0.8)
    ax.grid(axis="x", visible=False)
    labels = list(breakdown)
    values = [breakdown[k] for k in labels]
    bars = ax.bar(labels, values, color=[SEVERITY_COLORS[k] for k in labels], edgecolor=BG)
    ax.bar_label(bars, padding=3, color=TEXT, fontsize=9)
    ax.set_ylim(0, max(values + [1]) * 1.25)
    return _finish(fig, ax, "Incidents by Severity", "", "Incidents")


def team_performance_chart(teams: list[Any], assignments: list[Any]) -> bytes:
    """Grouped bars: dispatches vs. average resolution time per team."""
    rows = analytics.team_performance(teams, assignments)
    fig, ax = _figure(7.5, 4.0)
    ax.grid(axis="y", color=GRID, linestyle="--", linewidth=0.6, alpha=0.8)
    ax.grid(axis="x", visible=False)
    if not rows:
        _empty(ax)
        return _finish(fig, ax, "Team Performance")
    labels = [r["team_id"] for r in rows]
    x = np.arange(len(labels))
    dispatches = [r["dispatches"] for r in rows]
    avg_times = [r["avg_resolution_time"] for r in rows]
    bars = ax.bar(x - 0.2, dispatches, width=0.4, color="#818cf8", label="Dispatches")
    ax.bar_label(bars, padding=2, color=TEXT, fontsize=8)
    ax.set_xticks(x, labels)
    ax.set_ylabel("Dispatches", color=MUTED, fontsize=9)
    ax2 = ax.twinx()
    bars2 = ax2.bar(x + 0.2, avg_times, width=0.4, color="#f97316", label="Avg resolution (min)")
    ax2.bar_label(bars2, labels=[f"{t:.0f}" for t in avg_times], padding=2, color=TEXT, fontsize=8)
    ax2.tick_params(colors=MUTED, labelsize=9)
    ax2.set_ylabel("Avg resolution (min)", color=MUTED, fontsize=9)
    for spine in ax2.spines.values():
        spine.set_color(GRID)
    ax.set_ylim(0, max(dispatches + [1]) * 1.3)
    ax2.set_ylim(0, max(avg_times + [1]) * 1.3)
    handles = [bars, bars2]
    legend = ax.legend(handles, [h.get_label() for h in handles], facecolor=PANEL, edgecolor=GRID, fontsize=8, loc="upper right")
    for text in legend.get_texts():
        text.set_color(TEXT)
    return _finish(fig, ax, "Emergency Response Performance by Team")


CHART_BUILDERS: dict[str, Callable[[list[Any], list[Any], list[Any]], bytes]] = {
    "top_types": lambda inc, teams, asg: top_types_chart(inc),
    "area_frequency": lambda inc, teams, asg: area_frequency_chart(inc),
    "response_time": lambda inc, teams, asg: response_time_chart(inc),
    "severity": lambda inc, teams, asg: severity_chart(inc),
    "team_performance": lambda inc, teams, asg: team_performance_chart(teams, asg),
}


def render_chart(name: str, incidents: list[Any], teams: list[Any], assignments: list[Any]) -> bytes:
    if name not in CHART_BUILDERS:
        raise ValueError(f"Unknown chart '{name}'. Available: {', '.join(CHART_BUILDERS)}")
    return CHART_BUILDERS[name](incidents, teams, assignments)


def to_base64(png: bytes) -> str:
    return base64.b64encode(png).decode("ascii")


def render_all_charts(incidents: list[Any], teams: list[Any], assignments: list[Any]) -> dict[str, str]:
    """Render every chart and return ``{name: base64_png}``."""
    return {name: to_base64(builder(incidents, teams, assignments)) for name, builder in CHART_BUILDERS.items()}
