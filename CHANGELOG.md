# Changelog

## [0.3.0](https://github.com/Green-Earth-Group/Feasibility.frontend/compare/v0.2.2...v0.3.0) (2026-12-20)


### Features

* /login page, fallback to the backend, visual parity test and report ([#10](https://github.com/Green-Earth-Group/Feasibility.frontend/issues/10)) ([e3f4aa9](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/e3f4aa9d7205ef1850c6ae86a635193197a33674))
* **account:** a Reports page under Studies; the overview drops its studies table (balanced grid) ([#54](https://github.com/Green-Earth-Group/Feasibility.frontend/issues/54)) ([b1e88c9](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/b1e88c9ceb3b2892e66c6a2b138492d4dd177615))
* **account:** released results and the data dashboard on main (FET-83, FET-85) ([#53](https://github.com/Green-Earth-Group/Feasibility.frontend/issues/53)) ([a0d2d67](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/a0d2d670ecc7ff922e57a25850945d2d1dab0589))
* **account:** the customer's overview at /account and each order's history (FET-82) ([#48](https://github.com/Green-Earth-Group/Feasibility.frontend/issues/48)) ([79944e9](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/79944e9d98f220ab7200f31a7503ec5a661f6b7a))
* add the brand fonts (Raleway, Manrope, Work Sans, Bricolage Grotesque; OFL) ([6add825](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/6add825ec77de034f3e91ae78e118941109293eb))
* add the original stylesheets and icons unchanged ([0c4b9b7](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/0c4b9b7a57dae7bcbdd47405bc4e75ca1a7b8279))
* API client for the backend's {success, code, msg, data} envelope ([83b8900](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/83b890095c36a54e40e33e7ef11b9c71c3c30ee8))
* **api:** keep the backend's own message apart on ApiError ([415b9e8](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/415b9e87cb1bac0bdffc68b61d0aebf8b5f41f93))
* backend health checks (version, auth lookup, origin guard) ([fd150e1](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/fd150e16e73620b7ad26953d5f42423f6e431218))
* **client:** sign-in, password pages and the dashboard in Next.js ([#36](https://github.com/Green-Earth-Group/Feasibility.frontend/issues/36)) ([6857555](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/68575551d7a06894769047f51754c8c5cd22f914))
* cx() class-name helper ([d8611de](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/d8611dee4f459b39f82938ad5f9e57d2d17e9802))
* **deploy:** release-please tags and automatic deploys; the staff page links to the admin app ([#61](https://github.com/Green-Earth-Group/Feasibility.frontend/issues/61)) ([021e32e](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/021e32ea1a3dff8f49e0a9681f8639dd705634fb))
* **forms:** LoginForm ported from login.js (link and password modes) ([a61d035](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/a61d03577fe85d99868943efd63b8199ce3c244e))
* GET /healthz reports the app and backend health ([d4d5812](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/d4d581255e9a9da20b39c932e1ef4d54b8c1811c))
* **layout:** Mark and Logo from fe_mark.html ([b57b95a](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/b57b95abfbdc65b7965e765e4c426eabc0ce5b0d))
* **layout:** public header and footer from fe_header/fe_footer ([0e68aa2](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/0e68aa2842834ff00b2d82e39a1e9dc5e2fe2bf8))
* **layout:** PublicPage frame with skip link and hero ([77418b9](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/77418b92a37ddab5679f01333ea311ac60d4ed7b))
* link the original stylesheets per page, in template order ([16fbd4e](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/16fbd4ed5d2b3d2cfeb6241e376c25d6289519d9))
* **notifications:** the bell and the activity page (FET-86) ([#51](https://github.com/Green-Earth-Group/Feasibility.frontend/issues/51)) ([c126f70](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/c126f7066c70aff2e9062ee3ed8142c7330f7055))
* port the backend's safe sign-in redirect rules ([1e1129b](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/1e1129b1d0b0f1750006c10a0d738c2878a0dee7))
* proxy /api and /version to the FastAPI backend ([4a670b9](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/4a670b9dc9a28b2f17e7b6166c0ff89203319ed5))
* root layout with the favicon set, theme colour and font preload ([3c3281c](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/3c3281c734ea5293383235b9c76082a84e798f67))
* **ui:** Alert (info, error, warn) with the original roles and focus ([d8fb764](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/d8fb764ecb0cb3dd09c2ae489ab9bda087052fff))
* **ui:** Button, ButtonLink and NavButton on the original .fe-btn classes ([1121c01](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/1121c01c1b33147c220ce21e04fbd84584761145))
* **ui:** Card on .fe-card ([f6f8d56](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/f6f8d56a0845eefbf8202cae5410ed3d3fa92fb7))
* **ui:** Checkbox on .fe-check ([c21acd5](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/c21acd521435754d0145008a0a895b4f09b75c4a))
* **ui:** Field (label, control, error wiring) and TextInput ([2b9146b](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/2b9146ba7f6fe8c1a51c92e49b947655284a5040))
* **ui:** PasswordInput with the show/hide eye toggle ([8ada72c](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/8ada72c4fce0a7d36f617e13bde2571730b18e2b))
* **ui:** Tooltip (hover, focus, Escape) and InfoTip ([dc67420](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/dc67420fd3d243643006a36b0b04532ab3bc6be0))
* **ui:** tooltip styles from the brand tokens ([741cf35](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/741cf35aac9e64024f62f285c3129c3b3527d377))


### Bug Fixes

* **account:** the overview's lone card fills its column, its content centred (no empty band under the carbon outlook) ([#55](https://github.com/Green-Earth-Group/Feasibility.frontend/issues/55)) ([7698414](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/7698414789080325bf79b25236e33f7df10272d6))
* **ci:** mark the merged release pull request as tagged, so release-please opens the next one (FET-87) ([#64](https://github.com/Green-Earth-Group/Feasibility.frontend/issues/64)) ([71093cd](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/71093cd4e19c583409f5733511ff0d5bd07a9fed))
* **ci:** quote the deploy job's condition, which held a colon (the workflow did not parse) ([#63](https://github.com/Green-Earth-Group/Feasibility.frontend/issues/63)) ([11b94fd](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/11b94fdbbfdd8b3f40a5fc80b79abcb6e26bf30a))
* **results:** species not assessed for lack of climate data, and the standing trees taken out of the eligible land (follows feasibility-earth-app [#307](https://github.com/Green-Earth-Group/Feasibility.frontend/issues/307) and [#306](https://github.com/Green-Earth-Group/Feasibility.frontend/issues/306)) ([#60](https://github.com/Green-Earth-Group/Feasibility.frontend/issues/60)) ([49ce1ee](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/49ce1ee49699ab341220eeb52ab2189f06f94e82))
* **shell:** keep the sidebar in place between pages (FET-88) ([#66](https://github.com/Green-Earth-Group/Feasibility.frontend/issues/66)) ([1e917bf](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/1e917bfeaacdf4e7c712ad276a98bd83ee824783))

## [0.2.2](https://github.com/Green-Earth-Group/Feasibility.frontend/compare/v0.2.1...v0.2.2) (2026-12-20)


### Bug Fixes

* **shell:** keep the sidebar in place between pages (FET-88) ([#66](https://github.com/Green-Earth-Group/Feasibility.frontend/issues/66)) ([1e917bf](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/1e917bfeaacdf4e7c712ad276a98bd83ee824783))

## [0.2.1](https://github.com/Green-Earth-Group/Feasibility.frontend/compare/v0.2.0...v0.2.1) (2026-12-17)


### Bug Fixes

* **ci:** mark the merged release pull request as tagged, so release-please opens the next one (FET-87) ([#64](https://github.com/Green-Earth-Group/Feasibility.frontend/issues/64)) ([71093cd](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/71093cd4e19c583409f5733511ff0d5bd07a9fed))

## [0.2.0](https://github.com/Green-Earth-Group/Feasibility.frontend/compare/v0.1.0...v0.2.0) (2026-12-17)


### Features

* /login page, fallback to the backend, visual parity test and report ([#10](https://github.com/Green-Earth-Group/Feasibility.frontend/issues/10)) ([e3f4aa9](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/e3f4aa9d7205ef1850c6ae86a635193197a33674))
* **account:** a Reports page under Studies; the overview drops its studies table (balanced grid) ([#54](https://github.com/Green-Earth-Group/Feasibility.frontend/issues/54)) ([b1e88c9](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/b1e88c9ceb3b2892e66c6a2b138492d4dd177615))
* **account:** released results and the data dashboard on main (FET-83, FET-85) ([#53](https://github.com/Green-Earth-Group/Feasibility.frontend/issues/53)) ([a0d2d67](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/a0d2d670ecc7ff922e57a25850945d2d1dab0589))
* **account:** the customer's overview at /account and each order's history (FET-82) ([#48](https://github.com/Green-Earth-Group/Feasibility.frontend/issues/48)) ([79944e9](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/79944e9d98f220ab7200f31a7503ec5a661f6b7a))
* add the brand fonts (Raleway, Manrope, Work Sans, Bricolage Grotesque; OFL) ([6add825](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/6add825ec77de034f3e91ae78e118941109293eb))
* add the original stylesheets and icons unchanged ([0c4b9b7](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/0c4b9b7a57dae7bcbdd47405bc4e75ca1a7b8279))
* API client for the backend's {success, code, msg, data} envelope ([83b8900](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/83b890095c36a54e40e33e7ef11b9c71c3c30ee8))
* **api:** keep the backend's own message apart on ApiError ([415b9e8](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/415b9e87cb1bac0bdffc68b61d0aebf8b5f41f93))
* backend health checks (version, auth lookup, origin guard) ([fd150e1](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/fd150e16e73620b7ad26953d5f42423f6e431218))
* **client:** sign-in, password pages and the dashboard in Next.js ([#36](https://github.com/Green-Earth-Group/Feasibility.frontend/issues/36)) ([6857555](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/68575551d7a06894769047f51754c8c5cd22f914))
* cx() class-name helper ([d8611de](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/d8611dee4f459b39f82938ad5f9e57d2d17e9802))
* **deploy:** release-please tags and automatic deploys; the staff page links to the admin app ([#61](https://github.com/Green-Earth-Group/Feasibility.frontend/issues/61)) ([021e32e](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/021e32ea1a3dff8f49e0a9681f8639dd705634fb))
* **forms:** LoginForm ported from login.js (link and password modes) ([a61d035](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/a61d03577fe85d99868943efd63b8199ce3c244e))
* GET /healthz reports the app and backend health ([d4d5812](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/d4d581255e9a9da20b39c932e1ef4d54b8c1811c))
* **layout:** Mark and Logo from fe_mark.html ([b57b95a](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/b57b95abfbdc65b7965e765e4c426eabc0ce5b0d))
* **layout:** public header and footer from fe_header/fe_footer ([0e68aa2](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/0e68aa2842834ff00b2d82e39a1e9dc5e2fe2bf8))
* **layout:** PublicPage frame with skip link and hero ([77418b9](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/77418b92a37ddab5679f01333ea311ac60d4ed7b))
* link the original stylesheets per page, in template order ([16fbd4e](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/16fbd4ed5d2b3d2cfeb6241e376c25d6289519d9))
* **notifications:** the bell and the activity page (FET-86) ([#51](https://github.com/Green-Earth-Group/Feasibility.frontend/issues/51)) ([c126f70](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/c126f7066c70aff2e9062ee3ed8142c7330f7055))
* port the backend's safe sign-in redirect rules ([1e1129b](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/1e1129b1d0b0f1750006c10a0d738c2878a0dee7))
* proxy /api and /version to the FastAPI backend ([4a670b9](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/4a670b9dc9a28b2f17e7b6166c0ff89203319ed5))
* root layout with the favicon set, theme colour and font preload ([3c3281c](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/3c3281c734ea5293383235b9c76082a84e798f67))
* **ui:** Alert (info, error, warn) with the original roles and focus ([d8fb764](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/d8fb764ecb0cb3dd09c2ae489ab9bda087052fff))
* **ui:** Button, ButtonLink and NavButton on the original .fe-btn classes ([1121c01](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/1121c01c1b33147c220ce21e04fbd84584761145))
* **ui:** Card on .fe-card ([f6f8d56](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/f6f8d56a0845eefbf8202cae5410ed3d3fa92fb7))
* **ui:** Checkbox on .fe-check ([c21acd5](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/c21acd521435754d0145008a0a895b4f09b75c4a))
* **ui:** Field (label, control, error wiring) and TextInput ([2b9146b](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/2b9146ba7f6fe8c1a51c92e49b947655284a5040))
* **ui:** PasswordInput with the show/hide eye toggle ([8ada72c](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/8ada72c4fce0a7d36f617e13bde2571730b18e2b))
* **ui:** Tooltip (hover, focus, Escape) and InfoTip ([dc67420](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/dc67420fd3d243643006a36b0b04532ab3bc6be0))
* **ui:** tooltip styles from the brand tokens ([741cf35](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/741cf35aac9e64024f62f285c3129c3b3527d377))


### Bug Fixes

* **account:** the overview's lone card fills its column, its content centred (no empty band under the carbon outlook) ([#55](https://github.com/Green-Earth-Group/Feasibility.frontend/issues/55)) ([7698414](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/7698414789080325bf79b25236e33f7df10272d6))
* **ci:** quote the deploy job's condition, which held a colon (the workflow did not parse) ([#63](https://github.com/Green-Earth-Group/Feasibility.frontend/issues/63)) ([11b94fd](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/11b94fdbbfdd8b3f40a5fc80b79abcb6e26bf30a))
* **results:** species not assessed for lack of climate data, and the standing trees taken out of the eligible land (follows feasibility-earth-app [#307](https://github.com/Green-Earth-Group/Feasibility.frontend/issues/307) and [#306](https://github.com/Green-Earth-Group/Feasibility.frontend/issues/306)) ([#60](https://github.com/Green-Earth-Group/Feasibility.frontend/issues/60)) ([49ce1ee](https://github.com/Green-Earth-Group/Feasibility.frontend/commit/49ce1ee49699ab341220eeb52ab2189f06f94e82))
