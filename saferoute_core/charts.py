"""Lightweight NumPy-backed tactical SVG chart renderer.

Renders crisp dark-themed vector charts (``image/svg+xml``) without heavy C
plotting libraries so the Vercel Python serverless bundle stays far under the
250 MB limit while providing instant cold-start chart generation.
"""

from __future__ import annotations

import base64
import html
from typing import Any, Callable

import numpy as np

from . import analytics

BG = "#0B0D10"
PANEL = "#12161D"
GRID = "#1F2937"
TEXT = "#F3F4F6"
MUTED = "#9CA3AF"
AMBER = "#F59E0B"
CRIMSON = "#EF4444"
CYAN = "#06B6D4"
EMERALD = "#10B981"
SEVERITY_COLORS = {
    "Critical": "#EF4444",
    "High": "#F97316",
    "Medium": "#F59E0B",
    "Low": "#10B981",
}
PALETTE = ["#F59E0B", "#06B6D4", "#EF4444", "#10B981", "#38BDF8", "#FB923C", "#A78BFA", "#34D399"]


def _svg_shell(title: str, subtitle: str, body: str, width: int = 680, height: int = 360) -> bytes:
    esc_title = html.escape(title)
    esc_sub = html.escape(subtitle)
    doc = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" width="{width}" height="{height}" '
        f'role="img" aria-label="{esc_title}">'
        f'<rect width="{width}" height="{height}" rx="12" fill="{BG}"/>'
        f'<rect x="14" y="14" width="{width - 28}" height="{height - 28}" rx="10" fill="{PANEL}" stroke="{GRID}" stroke-width="1"/>'
        f'<text x="32" y="44" fill="{TEXT}" font-family="ui-sans-serif,system-ui,sans-serif" font-size="15" font-weight="700">{esc_title}</text>'
        f'<text x="32" y="63" fill="{MUTED}" font-family="ui-monospace,monospace" font-size="11">{esc_sub}</text>'
        f"{body}"
        f"</svg>"
    )
    return doc.encode("utf-8")


def _empty_svg(title: str, message: str = "No records available") -> bytes:
    body = (
        f'<text x="340" y="195" text-anchor="middle" fill="{MUTED}" '
        f'font-family="ui-monospace,monospace" font-size="13">{html.escape(message)}</text>'
    )
    return _svg_shell(title, "Awaiting telemetry data", body)


def top_types_chart(incidents: list[Any]) -> bytes:
    """Horizontal bar chart of incident-type frequency (Top 3 highlighted)."""
    counts = analytics.frequency_count(map(lambda i: analytics._f(i, "incident_type"), incidents))
    ranked = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))
    if not ranked:
        return _empty_svg("Top Reported Incident Types")

    max_val = max(v for _, v in ranked) or 1
    left, right, top = 165, 625, 86
    avail_h = 240
    row_h = min(36, max(22, avail_h // max(len(ranked), 1)))
    elems: list[str] = []
    for idx, (label, val) in enumerate(ranked[:8]):
        y = top + idx * row_h
        bar_w = max(6.0, (val / max_val) * (right - left))
        fill = CRIMSON if idx == 0 else (AMBER if idx < 3 else "#334155")
        rank_tag = f"#{idx + 1} " if idx < 3 else ""
        elems.append(
            f'<text x="{left - 12}" y="{y + row_h * 0.62:.1f}" text-anchor="end" fill="{TEXT if idx < 3 else MUTED}" '
            f'font-family="ui-sans-serif,system-ui,sans-serif" font-size="12" font-weight="{"700" if idx < 3 else "500"}">'
            f"{html.escape(rank_tag + str(label)[:20])}</text>"
        )
        elems.append(
            f'<rect x="{left}" y="{y + 4}" width="{bar_w:.1f}" height="{max(12, row_h - 10)}" rx="4" fill="{fill}"/>'
        )
        elems.append(
            f'<text x="{left + bar_w + 8:.1f}" y="{y + row_h * 0.62:.1f}" fill="{TEXT}" '
            f'font-family="ui-monospace,monospace" font-size="11" font-weight="700">{val}</text>'
        )
    return _svg_shell("Incident Types — Top 3 Highlighted", "Ranked via functools.reduce() frequency count", "".join(elems))


def area_frequency_chart(incidents: list[Any]) -> bytes:
    """Vertical bar chart of Bengaluru area incident frequency."""
    rows = analytics.area_frequency(incidents)
    if not rows:
        return _empty_svg("Incident Hotspots by Area")

    values = np.array([r["count"] for r in rows], dtype=float)
    max_v = float(np.max(values)) or 1.0
    x0, x1, y_top, y_base = 56, 636, 92, 294
    chart_h = y_base - y_top
    slot = (x1 - x0) / max(len(rows), 1)
    bar_w = min(56.0, slot * 0.62)

    elems: list[str] = [
        f'<line x1="{x0}" y1="{y_base}" x2="{x1}" y2="{y_base}" stroke="{GRID}" stroke-width="1.5"/>'
    ]
    for g in range(1, 5):
        gy = y_base - (g / 4) * chart_h
        elems.append(f'<line x1="{x0}" y1="{gy:.1f}" x2="{x1}" y2="{gy:.1f}" stroke="{GRID}" stroke-dasharray="4 4"/>')

    for idx, row in enumerate(rows[:8]):
        cx = x0 + idx * slot + slot / 2
        bh = max(6.0, (row["count"] / max_v) * (chart_h - 18))
        by = y_base - bh
        color = PALETTE[idx % len(PALETTE)]
        elems.append(f'<rect x="{cx - bar_w / 2:.1f}" y="{by:.1f}" width="{bar_w:.1f}" height="{bh:.1f}" rx="5" fill="{color}"/>')
        elems.append(
            f'<text x="{cx:.1f}" y="{by - 7:.1f}" text-anchor="middle" fill="{TEXT}" '
            f'font-family="ui-monospace,monospace" font-size="11" font-weight="700">{row["count"]} ({row["percentage"]:.0f}%)</text>'
        )
        elems.append(
            f'<text x="{cx:.1f}" y="{y_base + 18}" text-anchor="middle" fill="{MUTED}" '
            f'font-family="ui-sans-serif,system-ui,sans-serif" font-size="11">{html.escape(str(row["area"])[:14])}</text>'
        )
    return _svg_shell("Bengaluru Hotspot Zones", "Paired via zip(areas, counts, percentages)", "".join(elems))


def response_time_chart(incidents: list[Any]) -> bytes:
    """NumPy histogram of resolution times with mean & median vertical markers."""
    resolved = [i for i in incidents if analytics._f(i, "status") == "Resolved"]
    times = np.array(analytics.extract_resolution_times(resolved), dtype=float)
    if times.size == 0:
        return _empty_svg("Resolution Time Distribution", "No resolved incidents yet")

    bins_count = min(8, max(4, int(np.sqrt(times.size)) + 2))
    hist, edges = np.histogram(times, bins=bins_count)
    mean_v = float(np.mean(times))
    median_v = float(np.median(times))
    std_v = float(np.std(times))

    x0, x1, y_top, y_base = 58, 634, 96, 294
    chart_w = x1 - x0
    chart_h = y_base - y_top
    max_h = float(np.max(hist)) or 1.0
    t_min, t_max = float(edges[0]), float(edges[-1])
    span = max(t_max - t_min, 1.0)

    elems: list[str] = [f'<line x1="{x0}" y1="{y_base}" x2="{x1}" y2="{y_base}" stroke="{GRID}" stroke-width="1.5"/>']
    slot = chart_w / len(hist)
    for idx, count in enumerate(hist):
        bh = (float(count) / max_h) * (chart_h - 24)
        bx = x0 + idx * slot + 3
        by = y_base - bh
        elems.append(
            f'<rect x="{bx:.1f}" y="{by:.1f}" width="{max(8.0, slot - 6):.1f}" height="{bh:.1f}" rx="4" fill="{CYAN}" fill-opacity="0.82"/>'
        )
        if count > 0:
            elems.append(
                f'<text x="{bx + (slot - 6) / 2:.1f}" y="{by - 6:.1f}" text-anchor="middle" fill="{TEXT}" '
                f'font-family="ui-monospace,monospace" font-size="10">{int(count)}</text>'
            )
        elems.append(
            f'<text x="{bx:.1f}" y="{y_base + 18}" fill="{MUTED}" font-family="ui-monospace,monospace" font-size="10">{edges[idx]:.0f}m</text>'
        )

    def _x_pos(val: float) -> float:
        return x0 + min(1.0, max(0.0, (val - t_min) / span)) * chart_w

    mx, mdx = _x_pos(mean_v), _x_pos(median_v)
    elems.append(f'<line x1="{mx:.1f}" y1="{y_top}" x2="{mx:.1f}" y2="{y_base}" stroke="{AMBER}" stroke-width="2" stroke-dasharray="6 4"/>')
    elems.append(f'<line x1="{mdx:.1f}" y1="{y_top}" x2="{mdx:.1f}" y2="{y_base}" stroke="{EMERALD}" stroke-width="2" stroke-dasharray="3 3"/>')
    elems.append(
        f'<text x="{x1}" y="44" text-anchor="end" fill="{AMBER}" font-family="ui-monospace,monospace" font-size="11">'
        f"Mean {mean_v:.1f}m | Median {median_v:.1f}m | σ {std_v:.1f}m</text>"
    )
    return _svg_shell("Resolution Time Distribution (NumPy)", "np.histogram + np.mean / np.median / np.std", "".join(elems))


def severity_chart(incidents: list[Any]) -> bytes:
    """Severity breakdown bar chart."""
    breakdown = analytics.severity_breakdown(incidents)
    labels = list(breakdown.keys())
    values = [breakdown[k] for k in labels]
    max_v = max(values + [1])
    x0, x1, y_top, y_base = 76, 620, 96, 294
    chart_h = y_base - y_top
    slot = (x1 - x0) / len(labels)
    elems = [f'<line x1="{x0}" y1="{y_base}" x2="{x1}" y2="{y_base}" stroke="{GRID}" stroke-width="1.5"/>']
    for idx, sev in enumerate(labels):
        val = breakdown[sev]
        cx = x0 + idx * slot + slot / 2
        bh = max(6.0, (val / max_v) * (chart_h - 18)) if val else 3.0
        by = y_base - bh
        elems.append(f'<rect x="{cx - 34:.1f}" y="{by:.1f}" width="68" height="{bh:.1f}" rx="6" fill="{SEVERITY_COLORS[sev]}"/>')
        elems.append(
            f'<text x="{cx:.1f}" y="{by - 8:.1f}" text-anchor="middle" fill="{TEXT}" '
            f'font-family="ui-monospace,monospace" font-size="12" font-weight="700">{val}</text>'
        )
        elems.append(
            f'<text x="{cx:.1f}" y="{y_base + 20}" text-anchor="middle" fill="{TEXT}" '
            f'font-family="ui-sans-serif,system-ui,sans-serif" font-size="12" font-weight="600">{sev}</text>'
        )
    return _svg_shell("Incidents by Severity Tier", "Critical / High / Medium / Low categorization", "".join(elems))


def team_performance_chart(teams: list[Any], assignments: list[Any]) -> bytes:
    """Grouped bar chart comparing team dispatches vs average resolution minutes."""
    rows = analytics.team_performance(teams, assignments)
    if not rows:
        return _empty_svg("Emergency Response Team Performance")

    max_disp = max([r["dispatches"] for r in rows] + [1])
    max_avg = max([r["avg_resolution_time"] for r in rows] + [1.0])
    x0, x1, y_top, y_base = 56, 636, 98, 294
    chart_h = y_base - y_top
    slot = (x1 - x0) / len(rows)

    elems = [
        f'<line x1="{x0}" y1="{y_base}" x2="{x1}" y2="{y_base}" stroke="{GRID}" stroke-width="1.5"/>',
        f'<rect x="440" y="34" width="10" height="10" rx="2" fill="{CYAN}"/>'
        f'<text x="455" y="43" fill="{MUTED}" font-family="ui-monospace,monospace" font-size="11">Dispatches</text>',
        f'<rect x="538" y="34" width="10" height="10" rx="2" fill="{AMBER}"/>'
        f'<text x="553" y="43" fill="{MUTED}" font-family="ui-monospace,monospace" font-size="11">Avg Min</text>',
    ]
    for idx, row in enumerate(rows[:8]):
        cx = x0 + idx * slot + slot / 2
        bw = min(24.0, slot * 0.32)
        dh = max(4.0, (row["dispatches"] / max_disp) * (chart_h - 22)) if row["dispatches"] else 2.0
        ah = max(4.0, (row["avg_resolution_time"] / max_avg) * (chart_h - 22)) if row["avg_resolution_time"] else 2.0
        elems.append(f'<rect x="{cx - bw - 2:.1f}" y="{y_base - dh:.1f}" width="{bw:.1f}" height="{dh:.1f}" rx="3" fill="{CYAN}"/>')
        elems.append(
            f'<text x="{cx - bw / 2 - 2:.1f}" y="{y_base - dh - 5:.1f}" text-anchor="middle" fill="{CYAN}" '
            f'font-family="ui-monospace,monospace" font-size="10" font-weight="700">{row["dispatches"]}</text>'
        )
        elems.append(f'<rect x="{cx + 2:.1f}" y="{y_base - ah:.1f}" width="{bw:.1f}" height="{ah:.1f}" rx="3" fill="{AMBER}"/>')
        elems.append(
            f'<text x="{cx + bw / 2 + 2:.1f}" y="{y_base - ah - 5:.1f}" text-anchor="middle" fill="{AMBER}" '
            f'font-family="ui-monospace,monospace" font-size="10" font-weight="700">{row["avg_resolution_time"]:.0f}m</text>'
        )
        elems.append(
            f'<text x="{cx:.1f}" y="{y_base + 18}" text-anchor="middle" fill="{TEXT}" '
            f'font-family="ui-monospace,monospace" font-size="11">{html.escape(str(row["team_id"]))}</text>'
        )
    return _svg_shell("Response Unit Performance", "Dispatches handled vs. NumPy mean resolution minutes", "".join(elems))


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


def to_base64(svg: bytes) -> str:
    return base64.b64encode(svg).decode("ascii")


def render_all_charts(incidents: list[Any], teams: list[Any], assignments: list[Any]) -> dict[str, str]:
    """Render every chart and return ``{name: base64_svg}``."""
    return {name: to_base64(builder(incidents, teams, assignments)) for name, builder in CHART_BUILDERS.items()}
