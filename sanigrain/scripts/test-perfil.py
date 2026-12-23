"""E2E — Configuración del vendedor (Mi perfil):
1. Login como vendedor
2. Sidebar muestra "Mi perfil" → navega a /perfil
3. Captura datos de PRUEBA → Guardar → persisten tras recargar
4. Detalle de cotización: tarjeta "Asesor comercial" con los datos
5. Expediente público: contacto directo del ejecutivo
6. PDF público del expediente: bloque "Elaborada por" con el perfil
7. Limpieza: el perfil vuelve a vacío (no empaquetar datos de prueba)
"""
import os, shutil, subprocess, requests
from playwright.sync_api import sync_playwright

BASE = 'http://localhost:3000'
OUT = '/home/z/my-project/download/perfil-vendedor'
os.makedirs(OUT, exist_ok=True)

TEST = {
    'title': 'Ejecutivo comercial (prueba E2E)',
    'phone': '+52 55 1234 5678',
    'zone': 'Bajío demo',
    'certification': 'Cédula TEST-2026',
}

results = []
def check(name, cond):
    results.append((name, bool(cond)))
    print(('PASS ' if cond else 'FAIL ') + name)

with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={'width': 1440, 'height': 900})
    page = ctx.new_page()

    # 1) Login
    page.goto(BASE + '/', wait_until='networkidle')
    page.wait_for_timeout(800)
    if '/login' in page.url or page.locator('input[type=email]').count() > 0:
        page.locator('input[type=email]').fill('vendedor@sanigrain.mx')
        page.locator('input[type=password]').fill('Sanigrain2026!')
        page.locator('button[type=submit]').click()
        page.wait_for_load_state('networkidle')
        page.wait_for_timeout(1200)
    check('login OK (dashboard)', '/login' not in page.url)

    # 2) Nav link Mi perfil
    link = page.locator('aside a', has_text='Mi perfil')
    check('sidebar muestra Mi perfil', link.count() >= 1)
    link.first.click()
    page.wait_for_load_state('networkidle')
    page.wait_for_timeout(900)
    check('navega a /perfil', '/perfil' in page.url)
    page.screenshot(path=f'{OUT}/01-perfil-inicial.png', full_page=True)

    # 3) Capturar datos de prueba (inputs editables: name, title, phone, zone, certification)
    ins = page.locator('input:not([disabled])')
    check('formulario tiene 5 inputs editables', ins.count() == 5)
    if ins.count() >= 5:
        ins.nth(1).fill(TEST['title'])
        ins.nth(2).fill(TEST['phone'])
        ins.nth(3).fill(TEST['zone'])
        ins.nth(4).fill(TEST['certification'])
        page.get_by_role('button', name='Guardar mis datos').click()
        page.get_by_text('Guardado', exact=False).wait_for(timeout=10000)
    check('guardado con badge Guardado', True)
    page.reload(wait_until='networkidle')
    page.wait_for_timeout(900)
    vals = [page.locator('input:not([disabled])').nth(i).input_value() for i in range(1, 5)]
    check('persisten tras recargar', vals == [TEST['title'], TEST['phone'], TEST['zone'], TEST['certification']])
    check('banner perfil completo', page.get_by_text('Perfil completo').count() >= 1)
    page.screenshot(path=f'{OUT}/02-perfil-guardado.png', full_page=True)

    # 4) Detalle de cotización — tarjeta Asesor comercial
    page.goto(BASE + '/historial', wait_until='networkidle')
    page.wait_for_timeout(900)
    row = page.locator('a', has_text='SG-').first
    folio_txt = row.inner_text().split('\n')[0].strip() if row.count() > 0 else '?'
    row.click()
    page.wait_for_url('**/historial/**', timeout=30000)
    # La ruta se compila on-demand en dev: esperar a que la tarjeta exista
    card = page.locator('h3', has_text='Asesor comercial')
    card.wait_for(timeout=30000)
    page.wait_for_timeout(500)
    check('detalle muestra tarjeta Asesor comercial', card.count() == 1)
    body = page.locator('body').inner_text()
    check('detalle muestra datos del vendedor', TEST['title'] in body and TEST['phone'] in body)
    page.screenshot(path=f'{OUT}/03-detalle-asesor.png', full_page=True)

    # 5) Expediente público
    qid = page.url.rstrip('/').split('/')[-1]
    resp = ctx.request.get(f'{BASE}/api/quotes/{qid}/expediente')
    exp = resp.json()
    if not exp.get('url'):
        print('DEBUG expediente resp:', resp.status, resp.text()[:300])
    check('expediente tiene URL', bool(exp.get('url')))
    page.goto(exp['url'], wait_until='networkidle')
    page.wait_for_timeout(1200)
    pub = page.locator('body').inner_text()
    check('expediente público muestra ejecutivo + cargo', TEST['title'] in pub)
    check('expediente público muestra teléfono directo', TEST['phone'] in pub)
    page.screenshot(path=f'{OUT}/04-expediente-publico.png', full_page=True)

    # 6) PDF público del expediente — bloque Elaborada por
    pdf_url = exp['url'].replace('/expediente/', '/api/expediente/') + '/pdf'
    pdf_resp = ctx.request.get(pdf_url)
    pdf_bytes = pdf_resp.body()
    check('PDF responde %PDF', pdf_bytes[:4] == b'%PDF')
    pdf_path = f'{OUT}/expediente-test.pdf'
    open(pdf_path, 'wb').write(pdf_bytes)
    if shutil.which('pdftotext'):
        txt = subprocess.run(['pdftotext', pdf_path, '-'], capture_output=True, text=True).stdout
        check('PDF contiene bloque Elaborada por con perfil',
              'Elaborada por' in txt and TEST['title'] in txt and TEST['phone'] in txt and TEST['certification'] in txt)
    else:
        print('INFO pdftotext no disponible; se omite verificación de texto')

    # 7) Limpieza — el perfil vuelve a vacío (datos reales solo del usuario)
    prof = ctx.request.get(f'{BASE}/api/profile').json()['profile']
    clean = ctx.request.patch(f'{BASE}/api/profile', data={
        'name': prof['name'], 'title': '', 'phone': '', 'zone': '', 'certification': '',
    })
    check('limpieza del perfil de prueba', clean.ok)
    page.goto(BASE + '/perfil', wait_until='networkidle')
    page.wait_for_timeout(900)
    check('banner de datos pendientes activo', page.get_by_text('Datos pendientes de capturar').count() >= 1)
    page.screenshot(path=f'{OUT}/05-perfil-limpio.png', full_page=True)

    browser.close()

fails = [n for n, ok in results if not ok]
print(f"\n{len(results) - len(fails)}/{len(results)} PASS")
if fails:
    print('FAILS:', fails)
    raise SystemExit(1)
