# Third-party notices – RadIMO Cortex

Inventory date: 2026-12-16

RadIMO Cortex is proprietary software. Independent third-party components
retain their original licenses, copyright notices and disclaimers. The
project's proprietary LICENSE and EULA do not supersede these licenses.

This inventory covers the seven packages declared in `requirements.txt`,
selected commonly resolved indirect dependencies, and optional development
tools observed in the source tree. No third-party Python distributions
or external front-end library bundles were identified as checked-in files
in the reviewed source tree. Packages are installed separately by the
deployment process. The listed minimum versions are not a lockfile.

The primary upstream license texts for all seven direct Python dependencies
are reproduced below, as obtained on the inventory date. They document the
upstream projects, not every possible package version or binary wheel.
The license files and notices of the exact versions actually installed or
distributed govern in all cases. Supplement this inventory with all
resolved transitive dependencies and bundled native code when preparing
any redistributable VM, container image, offline installer or release.

## Direct runtime dependencies

| Component | License (main project) | Use | Upstream license |
| --- | --- | --- | --- |
| Flask | BSD-3-Clause | Web framework | [License](https://github.com/pallets/flask/blob/main/LICENSE.txt) |
| pandas | BSD-3-Clause | Tabular data processing | [License](https://github.com/pandas-dev/pandas/blob/main/LICENSE) |
| PyYAML | MIT | YAML configuration | [License](https://github.com/yaml/pyyaml/blob/main/LICENSE) |
| pytz | MIT | Time zones | [License](https://github.com/stub42/pytz/blob/master/LICENSE.txt) |
| Gunicorn | MIT | WSGI server | [License](https://github.com/benoitc/gunicorn/blob/master/LICENSE) |
| gevent | MIT (main project; bundled components may differ) | Gunicorn worker | [License](https://github.com/gevent/gevent/blob/master/LICENSE) |
| APScheduler | MIT | Declared scheduling dependency | [License](https://github.com/agronholm/apscheduler/blob/master/LICENSE.txt) |

## Selected indirect dependencies (not exhaustive)

| Component | License | Upstream license |
| --- | --- | --- |
| Jinja2 | BSD-3-Clause | [License](https://github.com/pallets/jinja/blob/main/LICENSE.txt) |
| Werkzeug | BSD-3-Clause | [License](https://github.com/pallets/werkzeug/blob/main/LICENSE.txt) |
| Click | BSD-3-Clause | [License](https://github.com/pallets/click/blob/main/LICENSE.txt) |
| itsdangerous | BSD-3-Clause | [License](https://github.com/pallets/itsdangerous/blob/main/LICENSE.txt) |
| MarkupSafe | BSD-3-Clause | [License](https://github.com/pallets/markupsafe/blob/main/LICENSE.txt) |
| Blinker | MIT | [License](https://github.com/pallets-eco/blinker/blob/main/LICENSE.txt) |
| NumPy | BSD-3-Clause (main project; wheel components may differ) | [License](https://github.com/numpy/numpy/blob/main/LICENSE.txt) |
| python-dateutil | Apache-2.0 and BSD-3-Clause (different contributions) | [License](https://github.com/dateutil/dateutil/blob/master/LICENSE) |
| greenlet | MIT and PSF-2.0 | [License](https://github.com/python-greenlet/greenlet/blob/master/LICENSE) |
| zope.interface / zope.event (where resolved via gevent) | ZPL-2.1 | [zope.interface](https://pypi.org/project/zope.interface/) / [zope.event](https://pypi.org/project/zope.event/) |
| tzlocal / tzdata / six / packaging (where resolved) | See exact installed package license | [tzlocal](https://pypi.org/project/tzlocal/) / [tzdata](https://pypi.org/project/tzdata/) / [six](https://pypi.org/project/six/) / [packaging](https://pypi.org/project/packaging/) |

Native components may be bundled by wheels, including OpenBLAS, GNU Fortran
runtime (GPL with GCC Runtime Library Exception), and other platform-specific
libraries in NumPy, as well as native dependencies through gevent or other
packages. The main project license alone does not describe the obligations
for those components. Preserve their license texts and notices and fulfill
any applicable source-code or source-offer requirements when redistributing.
See [NumPy license documentation](https://github.com/numpy/numpy/blob/main/doc/source/license.rst).

## Optional development and deployment components

| Component | License | Use |
| --- | --- | --- |
| [Matplotlib](https://github.com/matplotlib/matplotlib/blob/main/LICENSE/LICENSE) | PSF-based license | Development, testing or plotting |
| [Playwright](https://github.com/microsoft/playwright-python/blob/main/LICENSE) | Apache-2.0 | Development, testing or plotting |
| [pytest](https://github.com/pytest-dev/pytest/blob/main/LICENSE) | MIT | Development, testing or plotting |
| [nginx](https://nginx.org/en/docs/faq/license_copyright.html) | BSD-2-Clause (main project) | Optional reverse proxy installed separately |
| [CPython](https://docs.python.org/3/license.html) | Python Software Foundation license and other notices | Python runtime installed separately |

Playwright browser downloads, Chromium, OS packages, container base images,
fonts and external server components have their own licensing terms. They
are not covered by this inventory alone. System font names in CSS refer to
fonts available on the host; no separate font file distribution is implied.

## Release checklist

- Record the actual runtime package versions (e.g. `python -m pip freeze`)
  and generate a complete dependency/component inventory for the release.
- Preserve the exact installed packages' license, copyright and NOTICE files
  (including those for bundled binaries); do not remove them from images.
- Include all applicable license texts and notices with any distributed
  package, VM or container image. Check base-image and native-code obligations
  separately. A list of links alone is not a substitute for required notices.
- Review applicable copyleft, source availability and patent/NOTICE obligations
  and audit new components before shipping.
- For separately installed packages, retain their upstream licensing information
  and document the expected installation process.
- Keep this notice updated as dependencies and distribution methods change.

This is a source-repository notice, not a complete license manifest or
SBOM for an installed deployment. It does not impose additional conditions on
third-party software.

## Full primary upstream license texts – direct dependencies

The following texts are reproduced from the upstream projects. Copyright
and other notices are retained as provided. For each shipped version,
the accompanying upstream license files remain authoritative.

### Flask

Source: https://github.com/pallets/flask/blob/main/LICENSE.txt

```text
Copyright 2010 Pallets

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are
met:

1.  Redistributions of source code must retain the above copyright
    notice, this list of conditions and the following disclaimer.

2.  Redistributions in binary form must reproduce the above copyright
    notice, this list of conditions and the following disclaimer in the
    documentation and/or other materials provided with the distribution.

3.  Neither the name of the copyright holder nor the names of its
    contributors may be used to endorse or promote products derived from
    this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A
PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED
TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR
PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF
LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING
NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

### pandas

Source: https://github.com/pandas-dev/pandas/blob/main/LICENSE

```text
BSD 3-Clause License

Copyright (c) 2008-2011, AQR Capital Management, LLC, Lambda Foundry, Inc. and PyData Development Team
All rights reserved.

Copyright (c) 2011-2026, Open source contributors.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

* Redistributions of source code must retain the above copyright notice, this
  list of conditions and the following disclaimer.

* Redistributions in binary form must reproduce the above copyright notice,
  this list of conditions and the following disclaimer in the documentation
  and/or other materials provided with the distribution.

* Neither the name of the copyright holder nor the names of its
  contributors may be used to endorse or promote products derived from
  this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

### PyYAML

Source: https://github.com/yaml/pyyaml/blob/main/LICENSE

```text
Copyright (c) 2017-2021 Ingy döt Net
Copyright (c) 2006-2016 Kirill Simonov

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies
of the Software, and to permit persons to whom the Software is furnished to do
so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### pytz

Source: https://github.com/stub42/pytz/blob/master/LICENSE.txt

```text
Copyright (c) 2003-2019 Stuart Bishop <stuart@stuartbishop.net>

Permission is hereby granted, free of charge, to any person obtaining a
copy of this software and associated documentation files (the "Software"),
to deal in the Software without restriction, including without limitation
the rights to use, copy, modify, merge, publish, distribute, sublicense,
and/or sell copies of the Software, and to permit persons to whom the
Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL
THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
DEALINGS IN THE SOFTWARE.
```

### Gunicorn

Source: https://github.com/benoitc/gunicorn/blob/master/LICENSE

```text
2009-2026 (c) Benoît Chesneau <benoitc@gunicorn.org>
2009-2015 (c) Paul J. Davis <paul.joseph.davis@gmail.com>

Permission is hereby granted, free of charge, to any person
obtaining a copy of this software and associated documentation
files (the "Software"), to deal in the Software without
restriction, including without limitation the rights to use,
copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the
Software is furnished to do so, subject to the following
conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES
OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT
HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR
OTHER DEALINGS IN THE SOFTWARE.
```

### gevent

Source: https://github.com/gevent/gevent/blob/master/LICENSE

```text
MIT License

Except when otherwise stated (look at the beginning of each file) the software
and the documentation in this project are copyrighted by:

  Denis Bilenko and the contributors, http://www.gevent.org

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
"Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

### APScheduler

Source: https://github.com/agronholm/apscheduler/blob/master/LICENSE.txt

```text
The MIT License (MIT)

Copyright (c) 2009 Alex Grönholm

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of
the Software, and to permit persons to whom the Software is furnished to do so,
subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

