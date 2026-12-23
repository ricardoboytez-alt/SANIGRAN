"""Verificación live de la integración de seguridad en el sitio público."""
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
    check('login admin live 200', True)

    pg.goto(f'{BASE}/seguridad', wait_until='networkidle', timeout=90000)
    try:
        pg.locator('h3', has_text='Bitácora de seguridad').wait_for(timeout=20000)
        check('/seguridad live muestra bitácora', True)
        rows = pg.locator('text=Acceso concedido').count()
        check('bitácora live registra accesos', rows > 0, f'rows={rows}')
    except Exception as e:
        check('/seguridad live muestra bitácora', False, str(e)[:80])

    r = pg.request.get(f'{BASE}/api/seguridad/bitacora')
    check('API bitácora live 200 (admin)', r.ok, str(r.status))

    ctx2 = b.new_context()
    pg2 = ctx2.new_page()
    pg2.goto(f'{BASE}/login', wait_until='networkidle', timeout=90000)
    pg2.fill('input[type=email]', 'vendedor@sanigrain.mx')
    pg2.fill('input[type=password]', 'Sanigrain2026!')
    pg2.click('button[type=submit]')
    pg2.wait_for_url(f'{BASE}/', timeout=60000)
    pg2.goto(f'{BASE}/perfil', wait_until='networkidle', timeout=90000)
    pg2.wait_for_timeout(1000)
    check('Mi perfil live muestra Seguridad de la cuenta', pg2.locator('text=Seguridad de la cuenta').count() > 0)
    check('Mi perfil live botón Cambiar contraseña', pg2.locator('text=Cambiar contraseña').count() > 0)

    rr = pg2.request.get(f'{BASE}/api/seguridad/bitacora')
    check('API bitácora live 403 (vendedor)', rr.status in (403, 307), str(rr.status))

    b.close()

print(f"\n{len(PASS)} PASS / {len(FAIL)} FAIL")
import sys
sys.exit(1 if FAIL else 0)
