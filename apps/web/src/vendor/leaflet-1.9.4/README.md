# Leaflet 1.9.4 browser distribution (BSD-2-Clause)

Product web-only vendoring preserves the frozen workspace dependency lock and MCFT Runtime dependency graph. The minified JS and stylesheet are byte-for-byte the official release distribution mirrored in cdnjs/cdnjs under ajax/libs/leaflet/1.9.4/; official SRI values are listed at https://leafletjs.com/install.html.

- leaflet.js: Git blob a3bf693d0fcaff885cc5f21b3a699aaa567b3533; SHA-256 base64 20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=
- leaflet.css: Git blob 2961b7618a57617d1015d31d2094c425c3d86ce9; SHA-256 base64 p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=
- LICENSE: Leaflet/Leaflet v1.9.4 LICENSE, Git blob bcb3ba1aca095155857556d96e3193a50fe1bd11.

The isolated Observe browser loads the exact JavaScript from its same-origin build assets using SRI. The original CSS bytes are checked before the isolated R1 build, then Vite bundles CSS together with the other local styles. A source CSS SRI hash must not be applied to Vite's transformed output. No third-party script/CSS or CDN is allowed at runtime. First version deliberately uses only polygons, tile layers, native zoom/scale, and a custom basemap toolbar. Upstream marker icon and layer-switch icon assets referenced by the unmodified stylesheet are not used in this version; do not introduce Leaflet markers/native layer switcher without adding and verifying their original assets. The original stylesheet remains unchanged in the repository; the browser receives the ordinary bundled CSS. No changes to Leaflet upstream code. Upgrade through the ordinary product PR, reverify release bytes and test the actual browser. No frozen science dependency changes.
