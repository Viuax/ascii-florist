#!/bin/sh
# Rebuild lily/index.html: a single self-contained page with just the lily bouquet.
cd "$(dirname "$0")"
mkdir -p lily
sed -n '1,/<script>/p' lily/template.html > lily/index.html
cat js/ascii-engine.js js/bouquets/white-lilies.js >> lily/index.html
sed -n '/<\/script>/,$p' lily/template.html | sed '1s/^/  AsciiBloom.create(document.getElementById("stage"), { bouquet: BOUQUETS["white-lilies"], reserveBottom: 10, padding: 6, fitWidth: 0.86 });\n/' >> lily/index.html
