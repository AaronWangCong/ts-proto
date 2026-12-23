import { cpSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const targetDir = path.join(rootDir, 'sjzy-ts-proto');
const srcBuildDir = path.join(rootDir, 'build');
const destBuildDir = path.join(targetDir, 'build');
const registry = 'https://npm.shijizhongyun.com';

const run = (command, args, options = {}) => {
  const result = spawnSync(command, args, {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    ...options,
  });

  if (result.error) {
    console.error(`[publish:sjzy] 执行失败: ${command} ${args.join(' ')}`);
    console.error(result.error.message);
    process.exit(1);
  }

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
};

// 1. 构建
console.log('[publish:sjzy] 开始构建...');
run('yarn', ['build'], { cwd: rootDir });

// 2. 复制根目录 build 到 sjzy-ts-proto/build（先清空，避免残留旧文件）
if (!existsSync(srcBuildDir)) {
  console.error(`[publish:sjzy] 未找到构建产物: ${srcBuildDir}`);
  process.exit(1);
}

console.log('[publish:sjzy] 复制 build 目录到 sjzy-ts-proto...');
rmSync(destBuildDir, { recursive: true, force: true });
cpSync(srcBuildDir, destBuildDir, { recursive: true });

// 3. 发布 sjzy-ts-proto 到私有仓库
const env = {
  ...process.env,
  YARN_NPM_REGISTRY_SERVER: registry,
  YARN_NPM_PUBLISH_REGISTRY: registry,
};

// 从 .npmrc 读取当前仓库的认证信息（Yarn 4 不会自动读取 .npmrc）
const readNpmrcAuth = () => {
  const registryKey = `//${new URL(registry).host}/`;
  const candidates = [
    process.env.NPM_CONFIG_USERCONFIG,
    path.join(os.homedir(), '.npmrc'),
    path.join(rootDir, '.npmrc'),
    path.join(targetDir, '.npmrc'),
  ].filter(Boolean);

  for (const file of candidates) {
    let content;
    try {
      content = readFileSync(file, 'utf8');
    } catch {
      continue;
    }

    const config = {};
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#') || line.startsWith(';')) continue;
      const idx = line.indexOf('=');
      if (idx === -1) continue;
      const key = line.slice(0, idx).trim().toLowerCase();
      const value = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
      config[key] = value;
    }

    const token = config[`${registryKey}:_authtoken`];
    if (token) {
      return { token, ident: undefined, file };
    }

    const auth = config[`${registryKey}:_auth`];
    if (auth) {
      const ident = Buffer.from(auth, 'base64').toString('utf8');
      if (ident.includes(':')) {
        return { token: undefined, ident, file };
      }
    }

    const username = config[`${registryKey}:username`];
    const password = config[`${registryKey}:_password`];
    if (username && password) {
      return {
        token: undefined,
        ident: `${username}:${Buffer.from(password, 'base64').toString('utf8')}`,
        file,
      };
    }
  }

  return {};
};

const npmrcAuth = readNpmrcAuth();

// 优先使用环境变量中的 token，其次使用 .npmrc 中的认证配置
if (process.env.YARN_NPM_AUTH_TOKEN) {
  env.YARN_NPM_AUTH_TOKEN = process.env.YARN_NPM_AUTH_TOKEN;
} else if (process.env.NPM_TOKEN) {
  env.YARN_NPM_AUTH_TOKEN = process.env.NPM_TOKEN;
} else if (npmrcAuth.token) {
  env.YARN_NPM_AUTH_TOKEN = npmrcAuth.token;
  console.log(`[publish:sjzy] 已从 ${npmrcAuth.file} 读取认证 token`);
} else if (npmrcAuth.ident) {
  env.YARN_NPM_AUTH_IDENT = npmrcAuth.ident;
  console.log(`[publish:sjzy] 已从 ${npmrcAuth.file} 读取认证账号信息`);
} else {
  console.warn('[publish:sjzy] 未找到私有仓库认证信息，请配置 NPM_TOKEN 或 .npmrc');
}

env.YARN_NPM_ALWAYS_AUTH = 'true';

console.log(`[publish:sjzy] 开始发布到 ${registry}...`);
run('yarn', ['npm', 'publish', '--access', 'restricted'], {
  cwd: targetDir,
  env,
});
console.log('[publish:sjzy] 发布完成');
