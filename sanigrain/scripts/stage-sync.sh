#!/usr/bin/env bash
# SANIGRAIN MX — sincronización del stage para ZCode Sites (post-build)
# Uso: bash scripts/stage-sync.sh   (ejecutar DESPUÉS de `npx next build`)
#
# Lecciones aprendidas (v15):
#  - Turbopack externaliza better-sqlite3 y @prisma/client como SYMLINKS en
#    .next/node_modules/<paquete-hash>. El empaquetado de la nube NO preserva
#    symlinks → módulos colgantes → 500 en todo acceso a BD.
#    FIX: sincronizar con rsync -L (desreferenciar a archivos reales).
#  - Al desreferenciar better-sqlite3 llegan prebuilds multiplataforma que el
#    chequeo del paquete rechaza. Se eliminan del stage dejando solo linux-x64.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

STAGE=".zcode-site/stage"

# 1) Build output, desreferenciando symlinks (crítico) y excluyendo lo pesado/inútil
rsync -aL --delete \
  --exclude cache --exclude standalone --exclude node_modules \
  .next/ "$STAGE/.next/"

# 2) Módulos externos de Turbopack (.next/node_modules) con contenido real
rsync -aL --delete .next/node_modules/ "$STAGE/.next/node_modules/"

# 3) Podar binarios ajenos a linux x64 dentro del stage (el chequeo los rechaza)
find "$STAGE/.next/node_modules" -type f \( \
  -path "*prebuilds/darwin-*" -o -path "*prebuilds/win32-*" -o \
  -path "*prebuilds/linux-arm64.node" -o -path "*prebuilds/linuxmusl-*" \) -delete 2>/dev/null || true

# 4) Activos y lanzador
cp -r public/. "$STAGE/public/" 2>/dev/null || true
cp server.js package.json "$STAGE/" 2>/dev/null || true

# 5) Verificación mínima: BUILD_ID + binario nativo linux presente como archivo real
test -f "$STAGE/.next/BUILD_ID" || { echo "ERROR: falta BUILD_ID en stage"; exit 1; }
find "$STAGE/.next/node_modules" -type f -name "*.node" | grep -q . \
  || { echo "ERROR: falta binario nativo .node en stage/.next/node_modules"; exit 1; }
test -d "$STAGE/.next/node_modules/@prisma" || { echo "ERROR: falta @prisma externalizado en stage"; exit 1; }

echo "Stage sincronizado: $(find "$STAGE" -type f | wc -l) archivos"
echo "RECUERDA: /data en la nube es temporal. El sistema crea respaldos automáticos diarios"
echo "con rotación de 7 copias (instrumentation) y acepta disparo externo vía POST /api/cron/backup."
echo "Igual integra la BD operativa más reciente como db/custom.db del stage antes de desplegar."
