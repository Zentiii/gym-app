#!/bin/zsh
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 3 -P "$@" 2>&1 | grep -v -E "^(Blender|Fra:|Saved|$)|INFO|Read prefs"
