"""E2E configuración de vendedores (admin) — SANIGRAIN MX.
Uso: python3 scripts/test-vendedores.py   (requiere dev server en :3000)
"""
import sys

from playwright.sync_api import sync_playwright

BASE = 'http://localhost:3000'
VE = 'vendedor@sanigrain.mx'
PASS, FAIL = [], []


def check(name, ok, detail=''):
    (PASS if ok else FAIL).append(name)
    print(f"{'PASS' if ok else 'FAIL'} — {name}" + (f' | {detail}' if detail and not ok else ''))


with sync_playwright() as p:
    b = p.chromium.launch()
    admin = b.new_context().request
    vend = b.new_context().request

    r0 = admin.post(f'{BASE}/api/auth/login', data={'email': 'admin@sanigrain.mx', 'password': 'Sanigrain2026!'})
    check('login admin', r0.ok, str(r0.status))
    r0b = vend.post(f'{BASE}/api/auth/login', data={'email': VE, 'password': 'Sanigrain2026!'})
    check('login vendedor', r0b.ok, str(r0b.status))

    # 1. Vendedor NO puede configurar usuarios (RBAC)
    r1 = vend.patch(f'{BASE}/api/users?id=x', data={'title': 'Hack'})
    check('vendedor PATCH /api/users 403', r1.status == 403, str(r1.status))

    # 2. Admin lista usuarios con perfil comercial
    r2 = admin.get(f'{BASE}/api/users')
    check('GET /api/users 200', r2.ok, str(r2.status))
    users = (r2.json() if r2.ok else {}).get('users', [])
    ve = next((u for u in users if u['email'] == VE), None)
    check('vendedor presente con campos comerciales', bool(ve and 'title' in ve and 'zone' in ve), str(ve)[:80])

    # 3. Admin configura el perfil comercial del vendedor
    r3 = admin.patch(f'{BASE}/api/users?id={ve["id"]}',
                     data={'title': 'Ejecutivo comercial', 'phone': '+52 55 1234 5678'})
    check('admin configura cargo y teléfono', r3.ok, str(r3.status))

    # 4. El vendedor ve los valores en su perfil
    r4 = vend.get(f'{BASE}/api/profile')
    prof = (r4.json() if r4.ok else {}).get('profile', {})
    check('perfil vendedor refleja datos del admin', prof.get('title') == 'Ejecutivo comercial' and prof.get('phone') == '+52 55 1234 5678', str(prof)[:100])

    # 5. Bitácora registra CONFIG_CHANGE
    r5 = admin.get(f'{BASE}/api/seguridad/bitacora')
    types = {e.get('type') for e in (r5.json() if r5.ok else {}).get('events', [])}
    check('bitácora registra CONFIG_CHANGE', 'CONFIG_CHANGE' in types, str(types))

    # 6. UI: pestaña Vendedores y equipo con indicador de completitud
    page = b.new_context().request  # placeholder para mantener formato
    pg = b.new_context()
    pg.request.post(f'{BASE}/api/auth/login', data={'email': 'admin@sanigrain.mx', 'password': 'Sanigrain2026!'})
    ap = pg.new_page()
    ap.goto(f'{BASE}/configuracion', wait_until='networkidle', timeout=90000)
    ap.locator('text=Vendedores y equipo').first.click()
    ap.wait_for_timeout(600)
    check('tab muestra Incompleto · 2', ap.locator('text=Incompleto · 2').count() > 0)

    # 7. Completar los 4 campos → badge Completo
    r7 = admin.patch(f'{BASE}/api/users?id={ve["id"]}',
                     data={'zone': 'Bajío', 'certification': 'Céd. prof.'})
    check('admin completa zona y credencial', r7.ok, str(r7.status))
    ap.reload(wait_until='networkidle')
    ap.locator('text=Vendedores y equipo').first.click()
    ap.wait_for_timeout(600)
    check('tab muestra Perfil Completo', ap.locator('text=Completo').count() > 0)

    # 8. Mi perfil del vendedor muestra los datos configurados
    vp = b.new_context()
    vp.request.post(f'{BASE}/api/auth/login', data={'email': VE, 'password': 'Sanigrain2026!'})
    vpage = vp.new_page()
    vpage.goto(f'{BASE}/perfil', wait_until='networkidle', timeout=90000)
    vpage.wait_for_timeout(800)
    check('Mi perfil muestra Perfil completo', vpage.locator('text=Perfil completo').count() > 0)

    # 9. Limpieza: dejar los datos vacíos (no se inventan datos; el usuario los captura)
    r9 = admin.patch(f'{BASE}/api/users?id={ve["id"]}',
                     data={'title': '', 'phone': '', 'zone': '', 'certification': ''})
    check('limpieza de datos de prueba', r9.ok, str(r9.status))
    r9b = vend.get(f'{BASE}/api/profile')
    prof9 = (r9b.json() if r9b.ok else {}).get('profile', {})
    check('perfil vendedor vacío tras limpieza', not prof9.get('title') and not prof9.get('phone'), str(prof9)[:80])

    b.close()

print(f"\n{len(PASS)} PASS / {len(FAIL)} FAIL")
sys.exit(1 if FAIL else 0)
