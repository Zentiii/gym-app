#!/bin/sh
# Robi 01.webp … 12.webp z zrodlo.html (potrzebne: Google Chrome i cwebp). Uruchom z katalogu projektu.
CH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"; T=$(mktemp -d); P=8791
python3 -m http.server $P --bind 127.0.0.1 >/dev/null 2>&1 & SRV=$!; sleep 1
one(){ n=$(printf %02d $1)
  "$CH" --headless=new --user-data-dir="$T/p$1" --hide-scrollbars --force-device-scale-factor=2.5 --window-size=500,600 --virtual-time-budget=9000 \
    --screenshot="$T/$n.png" "http://127.0.0.1:$P/instrukcja/zrodlo.html?s=$1" >/dev/null 2>&1
  h=$(python3 -c "import re;print(re.findall(r'^ \[(\d+),',open('instrukcja/zrodlo.html',encoding='utf-8').read(),re.M)[$1-1])")
  cwebp -quiet -q 86 -crop 0 0 1000 $((h*5/2)) "$T/$n.png" -o "instrukcja/$n.webp" && echo "$n 400x$h"; }
for g in "1 2 3 4" "5 6 7 8" "9 10 11 12"; do W=; for i in $g; do one $i & W="$W $!"; done; wait $W; done
kill $SRV; rm -rf "$T"
