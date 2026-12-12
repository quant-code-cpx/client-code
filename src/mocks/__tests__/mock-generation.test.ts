import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setupServer } from 'msw/node';
import { spawnSync } from 'node:child_process';
import {
  rmSync,
  mkdirSync,
  existsSync,
  readdirSync,
  mkdtempSync,
  copyFileSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';

let root: string;
const fixture = () => join(root, 'src/mocks/data/notification.json');
const capture = () => join(root, 'out/mock-capture/notification/unreadCount.json');

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'quant-mocks-'));
  mkdirSync(join(root, 'scripts'));
  mkdirSync(join(root, 'src/mocks/data'), { recursive: true });
  for (const script of ['mock-response.mjs', 'generate-mocks.mjs', 'capture-mock-data.mjs']) {
    copyFileSync(join('scripts', script), join(root, 'scripts', script));
  }
  copyFileSync('src/mocks/data/notification.json', fixture());
  // 子进程只允许访问测试构造的内存响应。错误的登录、请求头或离线请求均使测试失败。
  writeFileSync(
    join(root, 'stub.mjs'),
    `
    globalThis.fetch = async (url, options) => {
      if (process.env.OFFLINE === '1' || url.includes('/auth/') || url.includes('/param-sensitivity') ||
        options.headers.Authorization !== 'Bearer demo-placeholder') process.exit(2);
      const body = JSON.parse(options.body);
      if (url.endsWith('/portfolio/detail') && body.portfolioId !== 'demo-id') process.exit(3);
      if (url.endsWith('/portfolio/pnl/history') &&
        (!/^[0-9]{8}$/.test(body.startDate) || !/^[0-9]{8}$/.test(body.endDate))) process.exit(3);
      const data = {
        '/api/notification/unread-count': { unreadCount: 371 },
        '/api/backtests/runs/list': { items: [{ id: 'demo-id' }] },
        '/api/portfolio/list': [{ id: 'demo-id' }],
        '/api/research-note/list': { notes: [{ id: 42 }] },
        '/api/user/list': { items: [{ id: 42 }] },
      }[new URL(url).pathname] ?? {};
      return Response.json({code: 0, data, message: ''});
    };
  `
  );
});

afterEach(() => {
  vi.doUnmock('../data/notification.json');
  rmSync(root, { recursive: true, force: true });
});

function invoke(script: string, args: string[], online = false) {
  return spawnSync(process.execPath, ['--import', './stub.mjs', 'scripts/' + script, ...args], {
    cwd: root,
    encoding: 'utf8',
    env: {
      MOCK_ACCESS_TOKEN: online ? 'demo-placeholder' : '',
      OFFLINE: online ? '0' : '1',
      npm_lifecycle_event: online ? 'mock:generate:fetch' : 'mock:generate',
    },
  });
}

it('兼容采集命令只写候选目录，离线导入后 MSW 返回新样本并保留同模块其他键', async () => {
  const before = readFileSync(fixture(), 'utf8');
  const fetched = invoke('capture-mock-data.mjs', [], true);
  expect(fetched.status, fetched.stderr).toBe(0);
  expect(fetched.stderr).toContain('mock:capture');
  expect(fetched.stdout + fetched.stderr).not.toContain('demo-placeholder');
  expect(readFileSync(fixture(), 'utf8')).toBe(before);
  expect(existsSync(capture())).toBe(true);
  const staged = join(root, 'out/mock-capture');
  expect(existsSync(join(staged, 'portfolio/pnlHistory.json'))).toBe(true);
  for (const group of readdirSync(staged)) {
    const keys = Object.keys(JSON.parse(readFileSync(`src/mocks/data/${group}.json`, 'utf8')));
    for (const file of readdirSync(join(staged, group))) {
      expect(keys).toContain(file.replace(/\.json$/, ''));
    }
  }
  const generated = invoke('generate-mocks.mjs', ['notification', 'unreadCount', capture()]);
  expect(generated.status, generated.stderr).toBe(0);
  const samples = JSON.parse(readFileSync(fixture(), 'utf8'));
  expect(samples.list).toEqual(JSON.parse(before).list);
  vi.doMock('../data/notification.json', () => ({ default: samples }));
  const { handlers } = await import('../handlers');
  const server = setupServer(...handlers);
  server.listen({ onUnhandledRequest: 'error' });
  try {
    const result = await fetch('http://localhost/api/notification/unread-count', {
      method: 'POST',
    });
    expect(await result.json()).toEqual({ code: 0, data: { unreadCount: 371 }, message: '' });
  } finally {
    server.close();
  }
});

it('无参数只展示说明，缺少本地令牌不发起采集', () => {
  const result = invoke('generate-mocks.mjs', []);
  expect(result.status).toBe(0);
  expect(result.stdout).toContain('yarn mock:generate notification unreadCount');
  const missing = invoke('capture-mock-data.mjs', []);
  expect(missing.status).toBe(1);
  expect(missing.stderr).toContain('MOCK_ACCESS_TOKEN');
  expect(existsSync(capture())).toBe(false);
});

it('未知样本名、错误响应和含认证材料的样本均不覆盖现有数据', () => {
  const before = readFileSync(fixture(), 'utf8');
  for (const [key, response] of [
    ['missing', { code: 0, data: {} }],
    ['unreadCount', { code: 500, data: null }],
    ['unreadCount', { code: 0, data: [{ access_token: 'demo-placeholder' }] }],
  ] as const) {
    writeFileSync(join(root, 'input.json'), JSON.stringify(response));
    const result = invoke('generate-mocks.mjs', ['notification', key, 'input.json']);
    expect(result.status).toBe(1);
    expect(result.stderr).not.toContain('demo-placeholder');
    expect(readFileSync(fixture(), 'utf8')).toBe(before);
  }
});
