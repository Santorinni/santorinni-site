// Bundles the hero script and embeds the model for file:// use.
// Setup once: npm i --no-save three@0.170.0 esbuild@0.24   Run: node tools/build-hero.mjs
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
await build({ entryPoints: ['tools/hero-head.src.js'], outfile: 'assets/hero-head.js', bundle: true, minify: true, format: 'iife', globalName: 'HeroHead', legalComments: 'inline' });
const glb = 'assets/models/santorinni-head.glb';
writeFileSync(glb + '.js', `window.HERO_HEAD_GLB="${readFileSync(glb, 'base64')}"`);
