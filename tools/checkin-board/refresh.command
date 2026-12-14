#!/bin/zsh
cd "${0:A:h}" || exit 1
umask 077
python3 refresh.py && open dashboard.html
