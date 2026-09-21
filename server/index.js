import { createServer } from 'node:http';
import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const serverDirectory = dirname(fileURLToPath(import.meta.url));
const usersFile = join(serverDirectory, 'data', 'users.json');
const hostPapersFile = join(serverDirectory, 'data', 'host-papers.json');
const hostAccessFile = join(serverDirectory, 'data', 'host-access.json');
const staticDirectory = resolve(serverDirectory, '..', 'dist');
function readLocalEnvironment() {
  try {
    return Object.fromEntries(readFileSync(join(serverDirectory, '..', '.env'), 'utf8').split(/\r?\n/).map((line) => line.trim()).filter((line) => line && !line.startsWith('#')).map((line) => {
      const separator = line.indexOf('=');
      return separator > 0 ? [line.slice(0, separator).trim(), line.slice(separator + 1).trim()] : null;
    }).filter(Boolean));
  } catch {
    return {};
  }
}
const localEnvironment = readLocalEnvironment();
const port = Number(process.env.AUTH_PORT || localEnvironment.AUTH_PORT || 8787);
const host = process.env.AUTH_HOST || localEnvironment.AUTH_HOST || '127.0.0.1';
const studentPassword = process.env.STUDENT_PASSWORD || localEnvironment.STUDENT_PASSWORD || 'yang123456';
const adminPassword = process.env.ADMIN_PASSWORD || localEnvironment.ADMIN_PASSWORD || 'admin123456';
const serveStatic = process.env.SERVE_STATIC === 'true' || localEnvironment.SERVE_STATIC === 'true';
const sessions = new Map();
const studySessions = new Map();
const hostSessions = new Map();
const allowedHostIds = new Set(['lidi', 'yangyang', 'chengzong', 'majianxing', 'zhangqingxian', 'zhaoxuejiao', 'yujunru']);
const hostNames = {
  lidi: '李迪',
  yangyang: '杨洋',
  chengzong: '程总',
  majianxing: '魏艺梦',
  zhangqingxian: '张清娴',
  zhaoxuejiao: '赵雪娇',
  yujunru: '郁君茹',
};

const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function json(response, status, body) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  response.end(JSON.stringify(body));
}

async function serveStaticFile(url, response) {
  const requestedFile = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).replace(/^\/+/, '');
  const filePath = resolve(staticDirectory, requestedFile);
  if (!filePath.startsWith(`${staticDirectory}${sep}`)) {
    json(response, 403, { ok: false, message: 'Access denied' });
    return;
  }

  try {
    const file = await readFile(filePath);
    response.writeHead(200, {
      'Content-Type': contentTypes[extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    response.end(file);
  } catch (error) {
    if (error.code === 'ENOENT' && !extname(requestedFile)) {
      await serveStaticFile(new URL('/', url), response);
      return;
    }
    json(response, 404, { ok: false, message: 'File not found' });
  }
}

function getToday() {
  return new Date().toISOString().slice(0, 10);
}

function normalizePhone(phone) {
  const value = String(phone || '').replace(/\s/g, '');
  return /^1\d{10}$/.test(value) ? value : null;
}

function normalizeUser(input, existing = {}) {
  const phone = normalizePhone(input.phone ?? existing.phone);
  if (!phone) return null;
  const expiresAt = String(input.expiresAt ?? existing.expiresAt ?? '').trim();
  if (expiresAt && !/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) return null;
  return {
    phone,
    name: String(input.name ?? existing.name ?? '').trim().slice(0, 40),
    expiresAt,
    enabled: input.enabled ?? existing.enabled ?? true,
    updatedAt: new Date().toISOString(),
  };
}

async function readUsers() {
  try {
    const value = JSON.parse(await readFile(usersFile, 'utf8'));
    return Array.isArray(value) ? value : [];
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

async function saveUsers(users) {
  await mkdir(dirname(usersFile), { recursive: true });
  await writeFile(usersFile, `${JSON.stringify(users, null, 2)}\n`, 'utf8');
}

async function readHostPapers() {
  try {
    const value = JSON.parse(await readFile(hostPapersFile, 'utf8'));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
}

async function saveHostPapers(papers) {
  await mkdir(dirname(hostPapersFile), { recursive: true });
  await writeFile(hostPapersFile, `${JSON.stringify(papers, null, 2)}\n`, 'utf8');
}

async function readHostAccess() {
  try {
    const value = JSON.parse(await readFile(hostAccessFile, 'utf8'));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
}

async function saveHostAccess(access) {
  await mkdir(dirname(hostAccessFile), { recursive: true });
  await writeFile(hostAccessFile, `${JSON.stringify(access, null, 2)}\n`, 'utf8');
}

function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return { salt, hash: scryptSync(password, salt, 64).toString('hex') };
}

function passwordMatches(password, record) {
  if (!record?.salt || !record?.hash) return false;
  const expected = Buffer.from(record.hash, 'hex');
  const actual = scryptSync(password, record.salt, 64);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

async function readBody(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? JSON.parse(text) : {};
}

function hasAdminSession(request) {
  const token = request.headers.authorization?.replace(/^Bearer\s+/i, '');
  return Boolean(token && sessions.get(token)?.expiresAt > Date.now());
}

function getStudySession(request) {
  const token = request.headers.authorization?.replace(/^Bearer\s+/i, '');
  const session = token ? studySessions.get(token) : null;
  if (!session || session.expiresAt <= Date.now()) {
    if (token) studySessions.delete(token);
    return null;
  }
  return { ...session, token };
}

function getHostSession(request, hostId, studySession) {
  const token = String(request.headers['x-host-token'] || '');
  const session = token ? hostSessions.get(token) : null;
  if (!session || session.expiresAt <= Date.now() || session.hostId !== hostId || session.studyToken !== studySession.token) {
    if (token) hostSessions.delete(token);
    return null;
  }
  return session;
}

function validateHostPaper(questions) {
  if (!Array.isArray(questions) || questions.length !== 200) return '试卷必须完整包含 200 道题。';

  for (let index = 0; index < questions.length; index += 1) {
    const question = questions[index];
    const slot = index + 1;
    const expectedType = slot <= 100 ? 'single' : slot <= 140 ? 'multiple' : 'judge';
    if (question?.id !== slot) return `第 ${slot} 个位置的题号不正确。`;
    if (question?.type !== expectedType) {
      const labels = { single: '单选题', multiple: '多选题', judge: '判断题' };
      return `第 ${slot} 题必须是${labels[expectedType]}，不能保存${labels[question?.type] || '未知题型'}。`;
    }
    if (!String(question.stem || '').trim()) return `第 ${slot} 题缺少题干。`;
    if (!Array.isArray(question.options) || question.options.length < 2) return `第 ${slot} 题选项不完整。`;
  }
  return '';
}

function toPublicUser(user) {
  return { phone: user.phone, name: user.name, expiresAt: user.expiresAt, enabled: user.enabled, updatedAt: user.updatedAt };
}

function canStudy(user) {
  return user?.enabled && (!user.expiresAt || user.expiresAt >= getToday());
}

async function handleRequest(request, response) {
  if (request.method === 'OPTIONS') {
    response.writeHead(204, { 'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Host-Token' });
    response.end();
    return;
  }

  const url = new URL(request.url, `http://${request.headers.host || host}`);
  try {
    if (serveStatic && !url.pathname.startsWith('/api/')) {
      await serveStaticFile(url, response);
      return;
    }

    if (request.method === 'GET' && url.pathname === '/api/health') {
      json(response, 200, { ok: true });
      return;
    }

    if (request.method === 'POST' && url.pathname === '/api/auth/login') {
      const body = await readBody(request);
      const phone = normalizePhone(body.phone);
      if (!phone || body.password !== studentPassword) {
        json(response, 401, { ok: false, message: '手机号或密码不正确。' });
        return;
      }
      const user = (await readUsers()).find((item) => item.phone === phone);
      if (!canStudy(user)) {
        json(response, 403, { ok: false, message: '该手机号尚未开通或授权已到期，请联系管理员。' });
        return;
      }
      const token = randomUUID();
      studySessions.set(token, { phone, expiresAt: Date.now() + 12 * 60 * 60 * 1000 });
      json(response, 200, { ok: true, user: toPublicUser(user), token });
      return;
    }

    if (request.method === 'GET' && url.pathname === '/api/auth/session') {
      const session = getStudySession(request);
      if (!session) {
        json(response, 401, { ok: false, message: '登录状态已失效，请重新登录。' });
        return;
      }
      json(response, 200, { ok: true });
      return;
    }

    if (request.method === 'POST' && url.pathname === '/api/host-access/verify') {
      const studySession = getStudySession(request);
      if (!studySession) {
        json(response, 401, { ok: false, message: '学员会话已失效，请重新登录。' });
        return;
      }
      const body = await readBody(request);
      const hostId = String(body.hostId || '');
      if (!allowedHostIds.has(hostId)) {
        json(response, 404, { ok: false, message: '未找到该主播。' });
        return;
      }
      const access = await readHostAccess();
      if (!access[hostId]?.hash) {
        json(response, 409, { ok: false, message: '该主播尚未设置专属密码，请联系管理员在权限后台设置。' });
        return;
      }
      if (!passwordMatches(String(body.password || ''), access[hostId])) {
        json(response, 401, { ok: false, message: '主播专属密码不正确。' });
        return;
      }
      const hostToken = randomUUID();
      hostSessions.set(hostToken, {
        hostId,
        phone: studySession.phone,
        studyToken: studySession.token,
        expiresAt: Date.now() + 12 * 60 * 60 * 1000,
      });
      json(response, 200, { ok: true, hostToken });
      return;
    }

    const hostPaperMatch = url.pathname.match(/^\/api\/host-papers\/(lidi|yangyang|chengzong|majianxing|zhangqingxian|zhaoxuejiao|yujunru)(?:\/(1|2))?$/);
    if (hostPaperMatch) {
      const studySession = getStudySession(request);
      if (!studySession) {
        json(response, 401, { ok: false, message: '学员会话已失效，请重新登录。' });
        return;
      }

      const hostId = hostPaperMatch[1];
      const paperId = hostPaperMatch[2] || '1';
      const paperStorageKey = paperId === '1' ? hostId : `${hostId}:2`;
      if (!allowedHostIds.has(hostId)) {
        json(response, 404, { ok: false, message: '未找到该主播。' });
        return;
      }
      if (!getHostSession(request, hostId, studySession)) {
        json(response, 403, { ok: false, message: '主播身份验证已失效，请返回主播名单重新输入专属密码。' });
        return;
      }

      if (request.method === 'GET') {
        const papers = await readHostPapers();
        json(response, 200, { ok: true, paper: papers[paperStorageKey] || null });
        return;
      }

      if (request.method === 'PUT') {
        const body = await readBody(request);
        const validationError = validateHostPaper(body.questions);
        if (validationError) {
          json(response, 400, { ok: false, message: validationError });
          return;
        }
        const papers = await readHostPapers();
        const paper = { hostId, paperId, updatedAt: new Date().toISOString(), questions: body.questions };
        papers[paperStorageKey] = paper;
        await saveHostPapers(papers);
        json(response, 200, { ok: true, paper });
        return;
      }
    }

    if (request.method === 'POST' && url.pathname === '/api/admin/login') {
      const body = await readBody(request);
      if (body.password !== adminPassword) {
        json(response, 401, { ok: false, message: '管理员密码不正确。' });
        return;
      }
      const token = randomUUID();
      sessions.set(token, { expiresAt: Date.now() + 8 * 60 * 60 * 1000 });
      json(response, 200, { ok: true, token });
      return;
    }

    if (url.pathname.startsWith('/api/admin/')) {
      if (!hasAdminSession(request)) {
        json(response, 401, { ok: false, message: '管理员会话已失效，请重新登录。' });
        return;
      }

      if (request.method === 'GET' && url.pathname === '/api/admin/users') {
        const users = await readUsers();
        json(response, 200, { ok: true, users: users.map(toPublicUser).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) });
        return;
      }

      if (request.method === 'GET' && url.pathname === '/api/admin/hosts') {
        const access = await readHostAccess();
        const hosts = Object.entries(hostNames).map(([id, name]) => ({
          id,
          name,
          passwordSet: Boolean(access[id]?.hash),
          updatedAt: access[id]?.updatedAt || '',
        }));
        json(response, 200, { ok: true, hosts });
        return;
      }

      const hostPasswordMatch = url.pathname.match(/^\/api\/admin\/hosts\/(lidi|yangyang|chengzong|majianxing|zhangqingxian|zhaoxuejiao|yujunru)\/password$/);
      if (request.method === 'PUT' && hostPasswordMatch) {
        const body = await readBody(request);
        const password = String(body.password || '');
        if (password.length < 8 || password.length > 72) {
          json(response, 400, { ok: false, message: '主播密码请输入 8—72 位字符。' });
          return;
        }
        const hostId = hostPasswordMatch[1];
        const access = await readHostAccess();
        access[hostId] = { ...hashPassword(password), updatedAt: new Date().toISOString() };
        await saveHostAccess(access);
        for (const [token, session] of hostSessions) {
          if (session.hostId === hostId) hostSessions.delete(token);
        }
        json(response, 200, { ok: true, host: { id: hostId, name: hostNames[hostId], passwordSet: true, updatedAt: access[hostId].updatedAt } });
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/admin/users') {
        const body = await readBody(request);
        const nextUser = normalizeUser(body);
        if (!nextUser) {
          json(response, 400, { ok: false, message: '请填写正确的 11 位手机号和有效期（YYYY-MM-DD）。' });
          return;
        }
        const users = await readUsers();
        const index = users.findIndex((item) => item.phone === nextUser.phone);
        if (index >= 0) users[index] = { ...users[index], ...nextUser };
        else users.push(nextUser);
        await saveUsers(users);
        json(response, 200, { ok: true, user: toPublicUser(nextUser) });
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/admin/users/batch') {
        const body = await readBody(request);
        const rows = Array.isArray(body.users) ? body.users.slice(0, 200) : [];
        const users = await readUsers();
        let saved = 0;
        const invalidRows = [];
        rows.forEach((row, index) => {
          const nextUser = normalizeUser(row);
          if (!nextUser) {
            invalidRows.push(index + 1);
            return;
          }
          const existingIndex = users.findIndex((item) => item.phone === nextUser.phone);
          if (existingIndex >= 0) users[existingIndex] = { ...users[existingIndex], ...nextUser };
          else users.push(nextUser);
          saved += 1;
        });
        await saveUsers(users);
        json(response, 200, { ok: true, saved, invalidRows });
        return;
      }

      const matchedPhone = url.pathname.match(/^\/api\/admin\/users\/(1\d{10})$/);
      if (request.method === 'PATCH' && matchedPhone) {
        const phone = matchedPhone[1];
        const body = await readBody(request);
        const users = await readUsers();
        const index = users.findIndex((item) => item.phone === phone);
        if (index < 0) {
          json(response, 404, { ok: false, message: '未找到该学员。' });
          return;
        }
        const nextUser = normalizeUser({ ...body, phone }, users[index]);
        if (!nextUser) {
          json(response, 400, { ok: false, message: '学员信息格式不正确。' });
          return;
        }
        users[index] = { ...users[index], ...nextUser };
        await saveUsers(users);
        json(response, 200, { ok: true, user: toPublicUser(users[index]) });
        return;
      }
    }

    json(response, 404, { ok: false, message: '接口不存在。' });
  } catch (error) {
    json(response, 500, { ok: false, message: '服务处理失败，请检查服务控制台。', detail: error.message });
  }
}

createServer(handleRequest).listen(port, host, () => {
  console.log(`授权服务运行于 http://${host}:${port}`);
});
