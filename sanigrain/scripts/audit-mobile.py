"""Auditoría responsiva 390×844 — detecta overflow horizontal por página.
Uso: python3 scripts/audit-mobile.py before|after
"""
import os, sys, json
from playwright.sync_api import sync_playwright

MODE = sys.argv[1] if len(sys.argv) > 1 else 'before'
BASE = os.environ.get('SG_BASE', 'http://localhost:3000')
OUT = f'/home/z/my-project/download/mobile-audit/{MODE}'
os.makedirs(OUT, exist_ok=True)
W = 390

PAGES = ['/', '/cotizador', '/historial', '/presolicitudes', '/programas',
         '/evaluaciones', '/catalogos', '/normativa', '/seguridad', '/perfil',
         '/configuracion']

JS = """() => {
  const inScroller = (el) => {
    let n = el.parentElement;
    while (n && n !== document.body) {
      const s = getComputedStyle(n);
      if (/(auto|scroll)/.test(s.overflowX)) return true;
      n = n.parentElement;
    }
    return false;
  };
  const doc = document.documentElement;
  const overflowPage = doc.scrollWidth - doc.clientWidth;
  const offenders = [];
  document.querySelectorAll('body *').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width > 5 && r.right > %d + 1 && !inScroller(el)) {
      offenders.push({ t: el.tagName + '.' + String(el.className).slice(0, 70), right: Math.round(r.right) });
    }
  });
  offenders.sort((a, b) => b.right - a.right);
  const uniq = []; const seen = new Set();
  for (const o of offenders) { if (!seen.has(o.t)) { seen.add(o.t); uniq.push(o); } if (uniq.length >= 6) break; }
  return { overflow: overflowPage, count: offenders.length, top: uniq };
}""" % W

results = []
with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={'width': W, 'height': 844},
                              user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1')
    page = ctx.new_page()

    page.goto(BASE + '/', wait_until='networkidle')
    page.wait_for_timeout(800)
    if page.locator('input[type=email]').count():
        page.fill('input[type=email]', 'admin@sanigrain.mx')
        page.fill('input[type=password]', 'Sanigrain2026!')
        page.click('button[type=submit]')
        page.wait_for_load_state('networkidle')
        page.wait_for_timeout(1200)

    # Detalle de cotización (primera del historial)
    resp = ctx.request.get(BASE + '/api/quotes')
    qid = resp.json()['quotes'][0]['id']
    pages = PAGES + [f'/historial/{qid}']

    for path in pages:
        try:
            page.goto(BASE + path, wait_until='networkidle', timeout=25000)
        except Exception:
            page.goto(BASE + path, wait_until='domcontentloaded', timeout=25000)
        page.wait_for_timeout(1200)
        r = page.evaluate(JS)
        name = path.replace('/', '_') or 'root'
        page.screenshot(path=f'{OUT}/{name[:40]}.png')
        flag = 'OVERFLOW' if r['overflow'] > 0 or r['count'] > 0 else 'ok'
        results.append((path, r['overflow'], r['count'], flag, r['top']))
        print(f"{flag:9} {path:28} overflow={r['overflow']:>4}px elems={r['count']:>3}")
        for o in r['top']:
            print(f"           └ {o['right']:>4}px  {o['t']}")

    browser.close()

bad = [x for x in results if x[3] == 'OVERFLOW']
print(f"\n{len(results) - len(bad)}/{len(results)} páginas OK")
json.dump([{'page': x[0], 'overflow': x[1], 'count': x[2], 'top': x[4]} for x in results],
          open(f'{OUT}/results.json', 'w'), indent=1)
