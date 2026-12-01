import {readFile, writeFile, rm} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

export function productionConfig(source, env) {
  const required = ['D1_DATABASE_ID', 'KV_NAMESPACE_ID', 'R2_BUCKET_NAME'];
  for (const name of required) {
    if (!env[name]) throw new Error('Missing deployment binding parameter: ' + name);
  }
  if (!/^[0-9a-f-]{36}$/i.test(env.D1_DATABASE_ID)) throw new Error('Invalid D1_DATABASE_ID');
  if (!/^[0-9a-f]{32}$/i.test(env.KV_NAMESPACE_ID)) throw new Error('Invalid KV_NAMESPACE_ID');
  if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(env.R2_BUCKET_NAME)) throw new Error('Invalid R2_BUCKET_NAME');
  const start = source.indexOf('#[[d1_databases]]');
  const end = source.indexOf('#[[send_email]]', start);
  if (start < 0 || end < 0 || !/^keep_vars = true$/m.test(source)) {
    throw new Error('Unexpected deployment template; refusing to deploy');
  }
  const bindings = [
    '[[d1_databases]]', 'binding = "db"', 'database_name = "email"',
    'database_id = ' + JSON.stringify(env.D1_DATABASE_ID), '',
    '[[kv_namespaces]]', 'binding = "kv"', 'id = ' + JSON.stringify(env.KV_NAMESPACE_ID), '',
    '[[r2_buckets]]', 'binding = "r2"', 'bucket_name = ' + JSON.stringify(env.R2_BUCKET_NAME), '', ''
  ].join('\n');
  return (source.slice(0, start) + bindings + source.slice(end))
    .replace(/^name = "cloud-mail"$/m, 'name = "mail"');
}

async function deploy() {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const configPath = resolve(root, 'wrangler.production.generated.toml');
  const source = await readFile(resolve(root, 'wrangler.toml'), 'utf8');
  // Validate every binding before invoking Wrangler or changing production.
  const config = productionConfig(source, process.env);
  await writeFile(configPath, config);
  try {
    const command = process.platform === 'win32' ? 'npx.cmd' : 'npx';
    const result = spawnSync(command, ['wrangler', 'deploy', '--config', configPath], {cwd: root, stdio: 'inherit'});
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error('Wrangler deployment failed');
  } finally {
    await rm(configPath, {force: true});
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await deploy();
}
