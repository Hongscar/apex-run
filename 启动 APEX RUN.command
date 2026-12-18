#!/bin/zsh
cd "${0:A:h}" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null && [[ -s "$HOME/.nvm/nvm.sh" ]]; then
  source "$HOME/.nvm/nvm.sh"
fi
if ! command -v node >/dev/null; then
  echo '请先安装 Node.js 22 或更新版本'
  read -k1
  exit 1
fi
if [[ ! -f node_modules/three/build/three.module.js || ! -d node_modules/ws || ! -d node_modules/qrcode || ! -d node_modules/@fontsource ]]; then
  npm ci --omit=dev --no-audit --no-fund || exit 1
fi
exec node server.js --open
