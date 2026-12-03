#!/bin/sh
set -eu

export NPM_CONFIG_REGISTRY='https://registry.npmjs.org/'
npm ci --registry='https://registry.npmjs.org/'
npm run build

rm -rf dist
mkdir -p dist/public
cp -R build-out/. dist/public/
cp server.js run.sh dist/
chmod 755 dist/run.sh
