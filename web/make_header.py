#!/usr/bin/env python3
"""Run after editing index.html:  python3 web/make_header.py"""
from pathlib import Path
here = Path(__file__).resolve().parent
html = (here / "index.html").read_text(encoding="utf-8")
assert ')ARGUSHTML"' not in html
out = here.parent / "ARGUS" / "web_page.h"
out.write_text('// Generated from web/index.html by web/make_header.py\n#pragma once\n#include <pgmspace.h>\n'
               'static const char INDEX_HTML[] PROGMEM = R"ARGUSHTML(' + html + ')ARGUSHTML";\n', encoding="utf-8")
print("wrote", out)
