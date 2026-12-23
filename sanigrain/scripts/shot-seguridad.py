"""Capturas de la integración de seguridad: bitácora (admin) y Mi perfil (contraseña)."""
from PIL import Image
from playwright.sync_api import sync_playwright

BASE = 'http://localhost:3000'
OUT = '/tmp/render/security'
import os
os.makedirs(OUT, exist_ok=True)

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1280, 'height': 900})
    pg = ctx.new_page()
    pg.goto(f'{BASE}/login', wait_until='networkidle', timeout=60000)
    pg.fill('input[type=email]', 'admin@sanigrain.mx')
    pg.fill('input[type=password]', 'Sanigrain2026!')
    pg.click('button[type=submit]')
    pg.wait_for_url(f'{BASE}/', timeout=30000)

    pg.goto(f'{BASE}/seguridad', wait_until='networkidle', timeout=90000)
    pg.locator('h3', has_text='Bitácora de seguridad').wait_for(timeout=20000)
    pg.wait_for_timeout(600)
    el = pg.locator('h3', has_text='Bitácora de seguridad').locator('xpath=ancestor::div[contains(@class,"sg-fade-up")]')
    el.first.screenshot(path=f'{OUT}/bitacora.png')

    pg.goto(f'{BASE}/perfil', wait_until='networkidle', timeout=90000)
    pg.wait_for_timeout(800)
    pg.screenshot(path=f'{OUT}/perfil.png', full_page=False)
    b.close()

# Montaje: bitácora (recorte) + perfil apilados verticalmente a mitad de escala
a = Image.open(f'{OUT}/bitacora.png')
c = Image.open(f'{OUT}/perfil.png')
a2 = a.resize((int(a.width * 0.72), int(a.height * 0.72)))
c2 = c.resize((int(c.width * 0.72), int(c.height * 0.72)))
H = a2.height + c2.height + 10
M = Image.new('RGB', (max(a2.width, c2.width), H), '#222')
M.paste(a2, (0, 0))
M.paste(c2, (0, a2.height + 10))
M.save(f'{OUT}/seguridad.jpg', quality=82)
print('ok ->', f'{OUT}/seguridad.jpg')
