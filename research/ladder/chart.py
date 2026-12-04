"""Draw ladder.svg: tested questions answered against megabytes downloaded, one step per degree."""
import json
from pathlib import Path
HERE = Path(__file__).resolve().parent; ROOT = HERE.parents[1]
bank = json.loads((ROOT/'site/bank/index.json').read_text()); questions = json.loads((ROOT/'site/questions.json').read_text())
roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII']; W, H, L, R, T, B = 720, 300, 8, 60, 24, 28
pts, mb, n = [], 0, 0
for stage in range(1 + max(g['stage'] for g in bank['groups'])):
    mb += sum(g['size'] for g in bank['groups'] if g['stage'] == stage)/1e6; n += sum(q['stage'] == stage for q in questions); pts.append((mb, n))
x = lambda v: L + v/600*(W - L - R); y = lambda v: H - B - v/600*(H - T - B)
out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" font-family="system-ui, sans-serif" font-size="12" fill="#888">',
       '<title>Tested questions answered exactly, against megabytes downloaded</title>']
for g in (0, 200, 400, 600):
    out.append(f'<line x1="{L}" x2="{W - R}" y1="{y(g):.1f}" y2="{y(g):.1f}" stroke="#888" stroke-opacity="{0.6 if g == 0 else 0.2}"/><text x="{L}" y="{y(g) - 5:.1f}">{g}{" questions" if g == 600 else ""}</text>')
for g in (0, 150, 300, 450, 600):
    out.append(f'<text x="{x(g):.1f}" y="{H - 8}" text-anchor="{"start" if g == 0 else "middle"}">{g}{" MB" if g == 600 else ""}</text>')
steps = [(0, 0)] + [c for (m, k), prev in zip(pts, [(0, 0)] + pts) for c in ((m, prev[1]), (m, k))]   # nothing new is answered until a degree is complete
out.append('<polyline points="%s" fill="none" stroke="#4f7cff" stroke-width="2" stroke-linejoin="round"/>' % ' '.join(f'{x(m):.1f},{y(k):.1f}' for m, k in steps))
for i, (m, k) in enumerate(pts):
    out.append(f'<circle cx="{x(m):.1f}" cy="{y(k):.1f}" r="3.5" fill="#4f7cff"/><text x="{x(m) - 7:.1f}" y="{y(k) - 7:.1f}" text-anchor="end">{roman[i]} · {k}</text>')
(HERE/'ladder.svg').write_text('\n'.join(out + ['</svg>']) + '\n'); print(pts)
