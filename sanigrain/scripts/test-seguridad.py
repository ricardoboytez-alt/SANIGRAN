"""E2E de seguridad — SANIGRAIN MX.
Verifica: flags de cookie, rechazo de credenciales inválidas, cambio de contraseña
con política, bitácora de seguridad (solo ADMIN) y su render en /seguridad.
Uso: python3 scripts/test-seguridad.py   (requiere dev server en :3000)
"""
import sys

from playwright.sync_api import sync_playwright

BASE = 'http://localhost:3000'
PASS = []
FAIL = []


def check(name: str, ok: bool, detail: str = ''):
    (PASS if ok else FAIL).append((name, detail))
    print(f"{'PASS' if ok else 'FAIL'} — {name}" + (f" | {detail}" if detail and not ok else ''))


with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context()
    api = ctx.request

    # 0. Estado determinista: la contraseña del vendedor demo debe ser la original
    r0 = api.post(f'{BASE}/api/auth/login', data={'email': 'vendedor@sanigrain.mx', 'password': 'Sanigrain2026!'})
    if not r0.ok:
        rb = api.post(f'{BASE}/api/auth/login', data={'email': 'vendedor@sanigrain.mx', 'password': 'Sanigrain2027!'})
        if rb.ok:
            api.post(f'{BASE}/api/profile/password',
                     data={'currentPassword': 'Sanigrain2027!', 'newPassword': 'Sanigrain2026!'})
            api.post(f'{BASE}/api/auth/logout')
        r0 = api.post(f'{BASE}/api/auth/login', data={'email': 'vendedor@sanigrain.mx', 'password': 'Sanigrain2026!'})
    check('estado inicial: vendedor con contraseña original', r0.ok, str(r0.status))

    # 1. Login correcto — cookie con HttpOnly y SameSite
    r = api.post(f'{BASE}/api/auth/login', data={'email': 'vendedor@sanigrain.mx', 'password': 'Sanigrain2026!'})
    check('login vendedor 200', r.ok, str(r.status))
    setc = (r.headers.get('set-cookie') or '')
    check('cookie HttpOnly', 'HttpOnly' in setc)
    check('cookie SameSite=Lax', 'samesite=lax' in setc.lower())

    # 2. Login con contraseña incorrecta
    r2 = api.post(f'{BASE}/api/auth/login', data={'email': 'vendedor@sanigrain.mx', 'password': 'Incorrecta99'})
    check('login inválido 401', r2.status == 401, str(r2.status))

    # 3. Bitácora: vendedor NO puede verla
    r3 = api.get(f'{BASE}/api/seguridad/bitacora')
    check('bitácora vendedor 403', r3.status == 403, str(r3.status))

    # 4. Cambio de contraseña — validaciones
    r4 = api.post(f'{BASE}/api/profile/password',
                  data={'currentPassword': 'MalaActual1', 'newPassword': 'Sanigrain2027!'})
    check('password actual incorrecta 400', r4.status == 400, str(r4.status))

    r5 = api.post(f'{BASE}/api/profile/password',
                  data={'currentPassword': 'Sanigrain2026!', 'newPassword': 'corta1'})
    check('política débil rechazada 400', r5.status == 400, str(r5.status))

    # 5. Cambio real de contraseña + acceso con la nueva
    r6 = api.post(f'{BASE}/api/profile/password',
                  data={'currentPassword': 'Sanigrain2026!', 'newPassword': 'Sanigrain2027!'})
    check('cambio de contraseña 200', r6.ok, str(r6.status))

    r7 = api.post(f'{BASE}/api/auth/login', data={'email': 'vendedor@sanigrain.mx', 'password': 'Sanigrain2027!'})
    check('login con nueva contraseña 200', r7.ok, str(r7.status))

    # 6. Restaurar contraseña original del vendedor (dentro de su sesión activa)
    r11 = api.post(f'{BASE}/api/profile/password',
                   data={'currentPassword': 'Sanigrain2027!', 'newPassword': 'Sanigrain2026!'})
    check('restaurar contraseña 200', r11.ok, str(r11.status))

    # 7. Logout audita
    r8 = api.post(f'{BASE}/api/auth/logout')
    check('logout 200', r8.ok, str(r8.status))

    # 8. Admin: bitácora API con eventos de seguridad
    r9 = api.post(f'{BASE}/api/auth/login', data={'email': 'admin@sanigrain.mx', 'password': 'Sanigrain2026!'})
    check('login admin 200', r9.ok, str(r9.status))
    r10 = api.get(f'{BASE}/api/seguridad/bitacora')
    check('bitácora admin 200', r10.ok, str(r10.status))
    events = (r10.json() if r10.ok else {}).get('events', [])
    types = {e.get('type') for e in events}
    check('bitácora registra LOGIN_OK', 'LOGIN_OK' in types, str(types))
    check('bitácora registra LOGOUT', 'LOGOUT' in types, str(types))
    check('bitácora registra PASSWORD_CHANGE', 'PASSWORD_CHANGE' in types, str(types))
    check('bitácora registra LOGIN_FAIL', 'LOGIN_FAIL' in types, str(types))
    ev = next((e for e in events if e.get('type') == 'PASSWORD_CHANGE'), None)
    check('evento PASSWORD_CHANGE con contexto', bool(ev and 'ip:' in (ev.get('context') or '')), str(ev))

    # 9. /seguridad en pantalla: admin ve bitácora, vendedor no
    page = ctx.new_page()
    page.goto(f'{BASE}/seguridad', wait_until='networkidle', timeout=60000)
    page.wait_for_timeout(800)
    check('/seguridad admin muestra bitácora', page.locator('h3', has_text='Bitácora de seguridad').count() > 0)
    check('/seguridad admin ve Acceso concedido', page.locator('text=Acceso concedido').count() > 0)

    ctx2 = b.new_context()
    api2 = ctx2.request
    r12 = api2.post(f'{BASE}/api/auth/login', data={'email': 'vendedor@sanigrain.mx', 'password': 'Sanigrain2026!'})
    check('re-login vendedor con contraseña original 200', r12.ok, str(r12.status))
    page2 = ctx2.new_page()
    page2.goto(f'{BASE}/seguridad', wait_until='networkidle', timeout=60000)
    page2.wait_for_timeout(800)
    count = page2.locator('h3', has_text='Bitácora de seguridad').count()
    check('/seguridad vendedor NO ve bitácora', count == 0, f'count={count}')
    check('/seguridad vendedor ve nota de permiso', page2.locator('text=únicamente para el rol ADMIN').count() > 0)

    b.close()

print(f"\n{len(PASS)} PASS / {len(FAIL)} FAIL")
sys.exit(1 if FAIL else 0)
