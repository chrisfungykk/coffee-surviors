import './native-host.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {coffeeCatalog,s} from '../client/build/soul_linker-JI7_ZzFw.js';
s({lang:'zh-TW'});
const manifest=JSON.parse(readFileSync(new URL('../client/assets/manifest.json',import.meta.url)));
const {coffeeCreatureCatalog}=await import('../native-engine.mjs');
writeFileSync(new URL('../admin/item-library.json',import.meta.url),JSON.stringify({...coffeeCatalog(manifest),...coffeeCreatureCatalog()}));
process.exit(0);
