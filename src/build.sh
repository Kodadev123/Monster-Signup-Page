#!/bin/sh
# Bundles three.js + main.js and inlines the result into ../index.html.
# Needs: npm i three@0.187.0 esbuild (run anywhere, pass NODE_PATH to that node_modules).
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
npx esbuild "$HERE/main.js" --bundle --minify --format=iife --legal-comments=none --outfile=/tmp/day03-app.js
python3 - "$HERE" <<'PY'
import sys
d=sys.argv[1]
page=open(d+'/page.html').read()
js=open('/tmp/day03-app.js').read().replace('</script','<\\/script')
open(d+'/../v2-3d-monster.html','w').write(page.replace('/*APP*/',js))
PY
echo built
