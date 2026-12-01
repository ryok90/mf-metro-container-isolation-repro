#!/bin/sh
# Applies one of the proposed @module-federation/metro changes to the installed package of both
# apps: `./fix.sh 1` (the remote's shared modules) or `./fix.sh 2` (the global prefix). Restart
# both dev servers afterwards; `npm start` clears Metro's cache.
set -eu
cd "$(dirname "$0")"
patch_file=$(ls fixes/"$1"-*.patch)
for app in host remote; do
  patch -p1 -N -r - -d "$app/node_modules/@module-federation/metro" < "$patch_file"
done
