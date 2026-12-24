"""Verificación live: configuración de vendedores en el sitio público."""
from playwright.sync_api import sync_playwright

BASE = 'https://sanigrain-cotizador-v6rn.zai-ai.site'
PASS, FAIL = [], []


def check(name, ok, detail=''):
    (PASS if ok else FAIL).append(name)
    print(f"{'PASS' if ok else 'FAIL'} — {name}" + (f' | {detail}' if detail and not ok else ''))


with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1280, 'height': 900})
    pg = ctx.new_page()
    pg.goto(f'{BASE}/login', wait_until='networkidle', timeout=90000)
    pg.fill('input[type=email]', 'admin@sanigrain.mx')
    pg.fill('input[type=password]', 'Sanigrain2026!')
    pg.click('button[type=submit]')
    pg.wait_for_url(f'{BASE}/', timeout=60000)

    pg.goto(f'{BASE}/configuracion', wait_until='networkidle', timeout=90000)
    try:
        pg.locator('text=Vendedores y equipo').first.click(timeout=15000)
        pg.wait_for_timeout(800)
        check('tab Vendedores y equipo visible', True)
        check('columna Perfil comercial', pg.locator('text=Perfil comercial').count() > 0)
        check('badge de completitud presente', pg.locator('text=Incompleto').count() > 0 or pg.locator('text=Completo').count() > 0)
        check('botón Nuevo vendedor / usuario', pg.locator('text=Nuevo vendedor / usuario').count() > 0)
    except Exception as e:
        check('tab Vendedores y equipo visible', False, str(e)[:80])

    r = pg.request.get(f'{BASE}/api/users')
    ok_api = r.ok
    body = r.json() if ok_api else {}
    fields_ok = ok_api and all(('title' in u and 'phone' in u) for u in body.get('users', []))
    check('API /api/users live con campos comerciales', fields_ok, f'status={r.status}')

    b.close()

print(f"\n{len(PASS)} PASS / {len(FAIL)} FAIL")
import sys
sys.exit(1 if FAIL else 0)
