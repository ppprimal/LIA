#!/usr/bin/env python3
"""
LIA Metro Dashboard - Visualizzazione ambiente selezionato
Genera una dashboard a stile metropolitana con i punti che rappresentano
gli harness disponibili e evidenzia quello scelto da Nemotron.

Quest'è una versione Python pura per la visualizzazione, separata dal modello.
"""

import sys
import json
import argparse
from pathlib import Path


# Available harnesses (same as backend)
HARNESSES = [
    {"id": "aider", "name": "Aider", "description": "Aider pair programming harness"},
    {"id": "opencode", "name": "OpenCode", "description": "OpenCode agent harness"},
    {"id": "hermes", "name": "Hermes Agent", "description": "Hermes agent harness"},
    {"id": "deepseek", "name": "Deepseek", "description": "Deepseek harness"},
]

# Color scheme for each harness
HARNESS_COLORS = {
    "aider": "#00d4aa",       # verde chiaro
    "opencode": "#ff6b35",    # arancione
    "hermes": "#0066ff",      # blu
    "deepseek": "#aa00aa",    # viola/magenta
}


def generate_metro_dashboard(selected_harness="aider", output_path=None):
    """
    Genera un file SVG con la dashboard a stile metropolitana.
    
    Args:
        selected_harness: L'harness selezionato (es. "aider")
        output_path: Percorso dove salvare l'SVG (None per stampare su stdout)
    """
    # Validate selected harness
    selected_id = selected_harness
    for harness in HARNESSES:
        if harness["id"] == selected_harness:
            selected_id = harness["id"]
            break
    
    # SVG dimensions
    width = 320
    height = 260
    
    # SVG content
    svg_parts = []
    
    # Background
    svg_parts.append(f'<rect width="{width}" height="{height}" fill="#0a0a0f" />')
    
    # Metro line (horizontal base)
    svg_parts.append(f'<line x1="50" y1="100" x2="250" y2="100" stroke="#2a2a3a" stroke-width="4" />')
    
    # Metro stops — vertical line, labels BESIDE the dots (readable)
    stop_xs = 60      # dot x position
    start_y = 90
    step_y = 44

    # vertical metro line
    line_top = start_y
    line_bottom = start_y + step_y * (len(HARNESSES) - 1)
    svg_parts.append(f'<line x1="{stop_xs}" y1="{line_top}" x2="{stop_xs}" y2="{line_bottom}" stroke="#2a2a3a" stroke-width="3" stroke-linecap="round" />')

    for i, harness in enumerate(HARNESSES):
        y = start_y + i * step_y
        is_selected = harness["id"] == selected_id
        color = HARNESS_COLORS.get(harness["id"], "#6b6b80")
        label_x = stop_xs + 24  # label BESIDE the dot, never overlapping

        if is_selected:
            # bigger glowing dot
            svg_parts.append(f'<rect x="{stop_xs - 12}" y="{y - 12}" width="24" height="24" rx="12" fill="#0a0a0f" />')
            svg_parts.append(f'<circle cx="{stop_xs}" cy="{y}" r="9" fill="{color}" />')
            svg_parts.append(f'<circle cx="{stop_xs}" cy="{y}" r="14" fill="none" stroke="{color}" stroke-opacity="0.35" stroke-width="3" />')
            svg_parts.append(f'<text x="{label_x}" y="{y - 1}" fill="#ececec" font-size="13" font-weight="600" font-family="sans-serif">{harness["name"]}</text>')
            svg_parts.append(f'<text x="{label_x}" y="{y + 13}" fill="#8a8a8a" font-size="10" font-family="sans-serif">{harness["description"]}</text>')
            svg_parts.append(f'<text x="{label_x + 90}" y="{y - 1}" fill="{color}" font-size="9" font-weight="700" font-family="sans-serif">ATTIVO</text>')
        else:
            svg_parts.append(f'<rect x="{stop_xs - 12}" y="{y - 12}" width="24" height="24" rx="12" fill="#0a0a0f" />')
            svg_parts.append(f'<circle cx="{stop_xs}" cy="{y}" r="6.5" fill="#3a3a3a" stroke="#4a4a4a" stroke-width="2" />')
            svg_parts.append(f'<text x="{label_x}" y="{y + 4}" fill="#8a8a8a" font-size="12" font-weight="500" font-family="sans-serif">{harness["name"]}</text>')
            svg_parts.append(f'<text x="{label_x + 90}" y="{y + 4}" fill="#4a4a4a" font-size="9" font-family="sans-serif">{harness["description"][:24]}</text>')

    # Title
    svg_parts.append(f'<text x="16" y="32" fill="#ececec" font-size="14" font-weight="700" font-family="sans-serif">Pipeline Ambienti</text>')
    svg_parts.append(f'<text x="16" y="50" fill="#6b6b80" font-size="10" font-family="sans-serif">LIA · selezione automatica Nemotron</text>')
    
    svg_content = "\n".join(svg_parts)
    
    full_svg = f'''<?xml version="1.0" encoding="UTF-8"?>
<svg width="{width}" height="{height}" viewBox="0 0 {width} {height}" 
     xmlns="http://www.w3.org/2000/svg">
  {svg_content}
</svg>'''
    
    if output_path:
        with open(output_path, 'w', encoding='utf-8') as f:
            f.write(full_svg)
        print(f"Dashboard salvato in: {output_path}")
    else:
        print(full_svg)


def main():
    parser = argparse.ArgumentParser(description="LIA Metro Dashboard Generator")
    parser.add_argument(
        "--harness", 
        choices=["aider", "opencode", "hermes", "deepseek"],
        default="aider",
        help="Harness selezionato (default: aider)"
    )
    parser.add_argument(
        "--output", 
        type=str,
        help="Percorso output file SVG"
    )
    parser.add_argument(
        "--task", 
        type=str,
        help="Task description (opzionale, per logging)"
    )
    
    args = parser.parse_args()
    
    print(f"\n=== LIA Metro Dashboard ===")
    print(f"Task: {args.task or 'Nessun task'}")
    print(f"Harness selezionato: {args.harness}")
    print()
    
    generate_metro_dashboard(args.harness, args.output)


if __name__ == "__main__":
    main()