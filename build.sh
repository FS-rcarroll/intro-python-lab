#!/bin/sh
set -eu

version=0.27.7
checksum=9bc8f127db6c590b191b9aee754022cb41b1a36c7bac233776c11c5ecb541be8
archive=$(mktemp)
trap 'rm -f "$archive"' EXIT HUP INT TERM

curl -fsSL "https://github.com/pyodide/pyodide/releases/download/$version/pyodide-core-$version.tar.bz2" -o "$archive"
echo "$checksum  $archive" | sha256sum -c -
mkdir -p static
tar -xjf "$archive" -C static
