#!/bin/zsh
# Kopiuje wygenerowane pliki z warsztatu (nowa/) do model/ pod nazwami, których używa model3d.js. Potem node pliki.mjs (spis ze skrótami, bez niego telefony nie pobiorą zmian).
cd "${0:A:h}/nowa" && M=../../..
k(){ [[ -f $1 ]] && cp "$1" "$M/$2" && echo "$2" }
k ruchy.json ruchy.json; k lekki_100000.glb.gz postac.bin; k surowa_kolor.webp kolor.webp; k lekki_NORMAL_100000.webp rzezba.webp; k lekki_AO_100000.webp cienie.webp
k lmies.gz miesnie.bin; k lmies.json miesnie.json; k lkor.json kor.json; for f in zg_*.gz(N); do k $f ${f%.gz}.bin; done
