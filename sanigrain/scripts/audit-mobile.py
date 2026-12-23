"""Auditoría responsivo 390x844 — SANIGRAIN MX.
Uso: python3 scripts/audit-mobile.py before|after
Genera capturas en /tmp/render/mobile/<fase>/ + reporte JSON de issues.
"""
import json
import os
import sys

from PIL import Image
from playwright.sync_api import sync_playwright

PHASE = sys.argv[1] if len(sys.argv) > 1 else 'before'
BASE = 'http://localhost:3000'
OUT = f'/tmp/render/mobile/{PHASE}'
os.makedirs(OUT, exist_ok=True)

PAGES = [
    ('dashboard', '/'),
    ('cotizador', '/cotizador'),
    ('historial', '/historial'),
    ('presolicitudes', '/presolicitudes'),
    ('programas', '/programas'),
    ('perfil', '/perfil'),
]

AUDIT_JS = """() => {
  const vw = window.innerWidth;
  const offenders = [];
  document.querySelectorAll('body *').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width > 10 && r.right > vw + 6) {
      const cs = getComputedStyle(el);
      if (cs.position === 'fixed') return;
      // ignorar contenedores con scroll horizontal intencional
      if (cs.overflowX === 'auto' || cs.overflowX === 'scroll') return;
      offenders.push({
        tag: el.tagName.toLowerCase(),
        cls: String(el.className || '').slice(0, 70),
        right: Math.round(r.right),
        w: Math.round(r.width),
      });
    }
  });
  const small = [];
  document.querySelectorAll('button, a, input, select, textarea, [role=button]').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && r.height < 36 && el.offsetParent !== null) {
      small.push({
        tag: el.tagName.toLowerCase(),
        h: Math.round(r.height),
        txt: (el.textContent || el.placeholder || '').trim().slice(0, 28),
      });
    }
  });
  return {
    vw,
    scrollW: document.documentElement.scrollWidth,
    overflowX: document.documentElement.scrollWidth > vw + 2,
    offenders: offenders.slice(0, 10),
    smallCount: small.length,
    small: small.slice(0, 10),
  };
}"""


def audit(page):
    return page.evaluate(AUDIT_JS)


def montage(names, path):
    tiles = [Image.open(f'{OUT}/{n}.png') for n in names]
    tw = 390
    th = 844
    tiles = [t.resize((tw, th)) for t in tiles]
    cols = 3
    rows = (len(tiles) + cols - 1) // cols
    M = Image.new('RGB', (cols * tw + (cols - 1) * 8, rows * th + (rows - 1) * 8), '#222')
    for i, t in enumerate(tiles):
        M.paste(t, ((i % cols) * (tw + 8), (i // cols) * (th + 8)))
    M.save(path, quality=82)
    print('montage ->', path)


results = {}
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                        is_mobile=True, has_touch=True)
    pg = ctx.new_page()
    pg.goto(f'{BASE}/login', wait_until='networkidle', timeout=60000)
    pg.wait_for_timeout(800)
    pg.screenshot(path=f'{OUT}/login.png')
    results['login'] = audit(pg)

    pg.fill('input[type=email]', 'vendedor@sanigrain.mx')
    pg.fill('input[type=password]', 'Sanigrain2026!')
    pg.click('button[type=submit]')
    pg.wait_for_url(f'{BASE}/', timeout=30000)
    pg.wait_for_load_state('networkidle', timeout=60000)

    for name, path in PAGES:
        try:
            pg.goto(f'{BASE}{path}', wait_until='networkidle', timeout=90000)
            pg.wait_for_timeout(1200)
        except Exception as e:
            results[name] = {'error': str(e)[:120]}
            continue
        pg.screenshot(path=f'{OUT}/{name}.png')
        results[name] = audit(pg)
        if name == 'dashboard':
            try:
                pg.click('button[aria-label="SANIGRAIN BOT"]', timeout=5000)
                pg.wait_for_timeout(1200)
                pg.screenshot(path=f'{OUT}/bot-panel.png')
                results['bot-panel'] = audit(pg)
                pg.click('button[aria-label="SANIGRAIN BOT"]', timeout=5000)
                pg.wait_for_timeout(400)
            except Exception as e:
                results['bot-panel'] = {'error': str(e)[:120]}

    # detalle historial
    try:
        pg.goto(f'{BASE}/historial', wait_until='networkidle', timeout=90000)
        pg.wait_for_timeout(1000)
        href = pg.evaluate("() => document.querySelector('a[href^=\"/historial/\"]')?.getAttribute('href') || ''")
        if href:
            pg.goto(f'{BASE}{href}', wait_until='networkidle', timeout=90000)
            pg.wait_for_timeout(1200)
            pg.screenshot(path=f'{OUT}/detalle.png')
            results['detalle'] = audit(pg)
        else:
            results['detalle'] = {'error': 'no link'}
    except Exception as e:
        results['detalle'] = {'error': str(e)[:120]}

    b.close()

for k, v in results.items():
    print(f'== {k}:', json.dumps(v, ensure_ascii=False)[:600])
json.dump(results, open(f'/tmp/render/mobile/{PHASE}-report.json', 'w'), ensure_ascii=False, indent=1)

names = [n for n, _ in PAGES if os.path.exists(f'{OUT}/{n}.png')]
if len(names) >= 6:
    montage(names[:3], f'{OUT}/m1.jpg')
    montage(names[3:6], f'{OUT}/m2.jpg')
else:
    montage(names, f'{OUT}/m1.jpg')
for extra in ('login', 'detalle', 'bot-panel'):
    if os.path.exists(f'{OUT}/{extra}.png'):
        img = Image.open(f'{OUT}/{extra}.png').resize((390, 844))
        img.save(f'{OUT}/{extra}.jpg', quality=82)
print('OK', PHASE)
