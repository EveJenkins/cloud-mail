import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {productionConfig} from '../scripts/deploy-production.mjs';
const source = await readFile(new URL('../wrangler.toml', import.meta.url), 'utf8');
const env = {D1_DATABASE_ID:'00000000-0000-0000-0000-000000000001',KV_NAMESPACE_ID:'00000000000000000000000000000001',R2_BUCKET_NAME:'email'};
test('production config keeps variables, assets, triggers and the existing binding names', () => {
 const config=productionConfig(source,env);
 assert.match(config,/^name = "mail"$/m);
 for (const name of ['db','kv','r2','ai','assets']) assert.ok(config.includes('binding = "'+name+'"'));
 assert.match(config,/^keep_vars = true$/m);
 assert.ok(config.includes('queue = "cloud-mail-delivery-events"'));
 assert.ok(config.includes('crons = ["0 * * * *"]'));
 assert.ok(config.includes('[build]'));
});
test('missing or invalid binding values fail before deployment', () => {
 for (const key of Object.keys(env)) {
   assert.throws(()=>productionConfig(source,{...env,[key]:''}),/Missing deployment binding/);
   assert.throws(()=>productionConfig(source,{...env,[key]:'invalid value'}),/Invalid/);
 }
});
test('unexpected template or missing variable preservation refuses deployment', () => {
 assert.throws(()=>productionConfig(source.replace('keep_vars = true','keep_vars = false'),env),/refusing/);
 assert.throws(()=>productionConfig(source.replace('#[[d1_databases]]','changed'),env),/refusing/);
});
