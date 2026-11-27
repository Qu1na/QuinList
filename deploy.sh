#!/usr/bin/env bash
# QuinList — despliegue en producción (ejecutar en el servidor, desde la raíz del repo)
#
# Uso:
#   chmod +x deploy.sh
#   ./deploy.sh              # actualizar: git pull + build + pm2 restart
#   ./deploy.sh --setup      # primera vez (deps, build, pm2 start)
#   ./deploy.sh --no-pull    # build sin git pull
#   sudo ./deploy.sh --nginx # instalar site nginx (HTTP)
#
set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$APP_DIR"

APP_NAME="quinlist"
APP_PORT="3012"
DOMAIN="quinlist.matubyte.com"

DO_PULL=true
DO_SETUP=false
DO_NGINX=false

usage() {
  cat <<EOF
QuinList — deploy

  ./deploy.sh              Actualizar app (git pull + build + pm2 restart)
  ./deploy.sh --setup      Primera instalación (crea .env, deps, build, pm2)
  ./deploy.sh --no-pull    Build y reinicio sin git pull
  sudo ./deploy.sh --nginx Instalar config nginx HTTP (proxy → :${APP_PORT})

Después del primer deploy con HTTP:
  sudo certbot --nginx -d ${DOMAIN}
  sudo cp deploy/nginx-quinlist.matubyte.com.conf /etc/nginx/sites-available/${DOMAIN}
  sudo nginx -t && sudo systemctl reload nginx
EOF
}

for arg in "$@"; do
  case "$arg" in
    --setup) DO_SETUP=true ;;
    --no-pull) DO_PULL=false ;;
    --nginx) DO_NGINX=true ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Opción desconocida: $arg"; usage; exit 1 ;;
  esac
done

require_package_json() {
  if [[ ! -f package.json ]]; then
    echo "ERROR: No hay package.json en $APP_DIR"
    echo "Clona o sube el proyecto completo antes de desplegar."
    exit 1
  fi
}

ensure_env() {
  if [[ ! -f .env ]]; then
    if [[ -f .env.example ]]; then
      cp .env.example .env
      echo "Creado .env desde .env.example."
      echo "Edita VITE_MATUDB_* con tus credenciales reales y vuelve a ejecutar deploy."
      exit 1
    fi
    echo "ERROR: Falta .env (copia .env.example y configura VITE_MATUDB_*)."
    exit 1
  fi

  if grep -qE 'tu-project-id|tu-api-key|anon_xxxx|mb_xxxx' .env 2>/dev/null; then
    echo "ERROR: .env tiene valores de ejemplo. Pon el PROJECT_ID y API_KEY reales de MatuDB."
    exit 1
  fi
}

# Evita Mixed Content: iframe HTTPS no puede llamar a http://sizor.online
ensure_sizor_https() {
  if [[ ! -f .env ]]; then
    return 0
  fi
  if grep -qE '^VITE_SIZOR_URL=http://' .env; then
    echo "==> Corrigiendo VITE_SIZOR_URL a https..."
    sed -i 's|^VITE_SIZOR_URL=http://|VITE_SIZOR_URL=https://|' .env
  fi
  if ! grep -qE '^VITE_SIZOR_URL=' .env; then
    echo 'VITE_SIZOR_URL=https://sizor.online' >> .env
  fi
}

prepare_env_for_build() {
  if [[ -f .env.production ]]; then
    if [[ ! -f .env.production.disabled ]]; then
      echo "==> Desactivando .env.production (Vite lo prioriza sobre .env en build)..."
      mv .env.production .env.production.disabled
    else
      rm -f .env.production
    fi
  fi

  echo "==> Variables MatuDB para el build:"
  grep -E '^VITE_MATUDB_' .env | sed 's/\(API_KEY=\).*/\1***oculto***/' || true
  grep -E '^VITE_SIZOR_URL=' .env || true
}

install_deps() {
  if [[ ! -f package-lock.json ]]; then
    echo "==> Sin package-lock.json, usando npm install..."
    npm install --legacy-peer-deps
  else
    echo "==> npm ci..."
    npm ci --legacy-peer-deps
  fi
}

build_app() {
  prepare_env_for_build
  echo "==> Build de producción (lee .env)..."
  npm run build
}

ensure_pm2() {
  if ! command -v pm2 >/dev/null 2>&1; then
    echo "==> Instalando PM2..."
    npm install -g pm2
  fi
}

start_pm2() {
  ensure_pm2
  echo "==> PM2 start (app + billing)..."
  pm2 delete "$APP_NAME" 2>/dev/null || true
  pm2 delete "${APP_NAME}-billing" 2>/dev/null || true
  pm2 start ecosystem.config.cjs
  pm2 save
}

restart_pm2() {
  ensure_pm2
  # Reinicia app estática y API de cobros (Landa Pay en :4012)
  if pm2 describe "$APP_NAME" >/dev/null 2>&1 || pm2 describe "${APP_NAME}-billing" >/dev/null 2>&1; then
    echo "==> PM2 restart ecosystem (quinlist + quinlist-billing)..."
    pm2 startOrReload ecosystem.config.cjs --update-env
    pm2 save
  else
    echo "==> PM2 no encontró procesos, iniciando ecosystem..."
    pm2 start ecosystem.config.cjs
    pm2 save
  fi
}

verify_local() {
  echo "==> Verificando http://127.0.0.1:${APP_PORT}..."
  if curl -sf -o /dev/null -I "http://127.0.0.1:${APP_PORT}"; then
    echo "OK — app respondiendo en puerto ${APP_PORT}"
  else
    echo "AVISO: no hubo respuesta en :${APP_PORT}. Revisa: pm2 logs ${APP_NAME}"
  fi

  echo "==> Verificando billing http://127.0.0.1:4012/api/health..."
  if curl -sf "http://127.0.0.1:4012/api/health"; then
    echo ""
    echo "OK — billing respondiendo en puerto 4012"
  else
    echo "AVISO: billing no responde en :4012. Revisa: pm2 logs ${APP_NAME}-billing"
    echo "        y que nginx tenga location /api/ → 127.0.0.1:4012"
  fi
}

install_nginx() {
  if [[ "$(id -u)" -ne 0 ]]; then
    echo "ERROR: --nginx requiere sudo."
    exit 1
  fi
  bash "$APP_DIR/scripts/install-nginx-quinlist.sh"
}

git_pull() {
  if [[ -d .git ]] && command -v git >/dev/null 2>&1; then
    echo "==> git pull..."
    # Preservar .env del servidor (secretos locales no deben perderse)
    local env_backup=""
    if [[ -f .env ]]; then
      env_backup="$(mktemp)"
      cp .env "$env_backup"
      echo "==> Backup de .env → $env_backup"
    fi

    # Si .env está trackeado y tiene cambios locales, sacarlo del camino
    if git ls-files --error-unmatch .env >/dev/null 2>&1; then
      git update-index --assume-unchanged .env 2>/dev/null || true
      git checkout --ours .env 2>/dev/null || true
      # Descartar solo el conflicto de .env sin perder el archivo en disco
      if ! git diff --quiet -- .env 2>/dev/null; then
        git stash push -m "deploy-env-$(date +%s)" -- .env || true
      fi
    fi

    # El prerender reescribe estos archivos en public/ en cada build: se descartan
    # para que no bloqueen el pull ("Your local changes would be overwritten").
    git checkout -- public/llms.txt public/llms-full.txt public/sitemap.xml \
      public/sitemap-index.xml public/robots.txt 2>/dev/null || true

    git pull --ff-only

    # Restaurar .env del servidor (prioridad a secretos locales)
    if [[ -n "$env_backup" && -f "$env_backup" ]]; then
      cp "$env_backup" .env
      rm -f "$env_backup"
      echo "==> .env del servidor restaurado"
    fi
  else
    echo "==> Sin repo git, omitiendo pull."
  fi
}

# --- Nginx only ---
if $DO_NGINX; then
  install_nginx
  exit 0
fi

require_package_json
ensure_env
ensure_sizor_https

if $DO_SETUP; then
  echo "==> Setup inicial QuinList en $APP_DIR"
  install_deps
  build_app
  start_pm2
  verify_local
  echo ""
  echo "Setup listo. Siguiente paso:"
  echo "  sudo ./deploy.sh --nginx"
  echo "  sudo certbot --nginx -d ${DOMAIN}"
  exit 0
fi

# --- Deploy / update ---
echo "==> Deploy QuinList en $APP_DIR"

if $DO_PULL; then
  git_pull
fi

ensure_sizor_https
install_deps
build_app
restart_pm2
verify_local

echo ""
echo "Deploy completado — https://${DOMAIN}"
