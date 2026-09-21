import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft } from '@phosphor-icons/react/dist/csr/ArrowLeft';
import { ArrowRight } from '@phosphor-icons/react/dist/csr/ArrowRight';
import { Calculator } from '@phosphor-icons/react/dist/csr/Calculator';
import { Flag } from '@phosphor-icons/react/dist/csr/Flag';
import { PencilSimple } from '@phosphor-icons/react/dist/csr/PencilSimple';
import { Trash } from '@phosphor-icons/react/dist/csr/Trash';
import { X } from '@phosphor-icons/react/dist/csr/X';
import QuestionWorkspace from './QuestionWorkspace';
import questionBank from './data/questions.json';
import yangyangQuestionBank from './data/yangyang-questions.json';

const EXAM_TITLE = '全国消防设施操作员(中级)技能鉴定理论在线考试';
const EXAM_DURATION_SECONDS = 60 * 90 - 7;
const LOGIN_PASSWORD = 'yang123456';
const CAPTCHA_CODES = ['spzk5m', 'a7q2vd', 'k9m4rx', 'h2x8pn', 'w6c3jt'];

function isInternalTabletOrigin() {
  if (typeof window === 'undefined') return false;
  const { hostname, port } = window.location;
  return port === '8091' || (import.meta.env.DEV && ['127.0.0.1', 'localhost'].includes(hostname));
}

export function InternalTabletGate({ children }) {
  if (isInternalTabletOrigin()) return children;
  return (
    <main className="internal-only-screen" translate="no">
      <section className="internal-only-card">
        <p>内部系统</p>
        <h1>平板机考版仅限内部入口访问</h1>
        <span>请使用单位提供的平板版访问地址。</span>
      </section>
    </main>
  );
}

const EXAM_SECTIONS = [
  { id: 'single', label: '单选题', count: 100, totalScore: 50, type: 'single' },
  { id: 'multiple', label: '多选题', count: 40, totalScore: 20, type: 'multiple' },
  { id: 'judge', label: '判断题', count: 60, totalScore: 30, type: 'judge' },
];

const HOST_QUESTION_BANKS = {
  lidi: { name: '李迪', description: '当前系统内置题库', defaultBatchId: 'system-built-in', questions: questionBank },
  yangyang: { name: '杨洋', description: '杨洋专属题库', defaultBatchId: 'yangyang-2026-08-29', questions: yangyangQuestionBank },
  chengzong: { name: '程总', description: '程总专属题库', defaultBatchId: 'system-built-in', questions: questionBank },
  majianxing: { name: '魏艺梦', description: '魏艺梦专属题库', defaultBatchId: 'system-built-in', questions: questionBank },
  zhangqingxian: { name: '张清娴', description: '张清娴专属题库', defaultBatchId: 'system-built-in', questions: questionBank },
  zhaoxuejiao: { name: '赵雪娇', description: '赵雪娇专属题库', defaultBatchId: 'system-built-in', questions: questionBank },
  yujunru: { name: '郁君茹', description: '郁君茹专属题库', defaultBatchId: 'system-built-in', questions: questionBank },
};

const disciplineRules = [
  '考生进入考场后应按指定的座位就座，并将身份证摆在桌面左上角。证件不全者不准进入考场。迟到30分钟不得入场。',
  '考生不得携带任何与考核有关的资料进入考场（已经带入的请将其放在考场前面的非考核区），所有通讯工具必须关闭。考核正式开始后，如在现场发现携有有关资料、或者通讯工具未关闭，一律按作弊处理，成绩作废。',
  '考核期间不准吸烟，考生不论因何原因离开考场均不得再进入考场。',
  '考场30分钟后，考生方可交卷。考生需交卷时，按系统提示提交后安静、迅速离开考场。',
  '考核结束时间到，系统将自动收取试卷，考生迅速离开考场，不得在考场逗留。',
  '考生在登录系统考生时，应检查省份信息、报考等级是否与申报一致。',
  '考生不得要求监考人员解释试题，如遇试题乱码、设备故障等问题可举手询问。考生须保持考场安静，不许交头接耳，严禁偷看他人试题。对违反考场纪律者，监考人员有权作出警告以至取消其考核资格的决定。',
  '与考核无关人员一律不得进入考场。',
];

function formatRemainingTime(seconds) {
  const hours = String(Math.floor(seconds / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((seconds % 3600) / 60)).padStart(2, '0');
  const secs = String(seconds % 60).padStart(2, '0');
  return `${hours}:${minutes}:${secs}`;
}

function isAnswered(answer) {
  return Array.isArray(answer) ? answer.length > 0 : Boolean(answer);
}

function isCorrectAnswer(question, answer) {
  if (!isAnswered(answer)) return false;
  if (question.type !== 'multiple') return answer === question.correct;
  if (answer.length !== question.correct.length) return false;
  return question.correct.every((option) => answer.includes(option));
}

function FireEmblem({ compact = false }) {
  return (
    <span className={`fire-emblem ${compact ? 'fire-emblem--compact' : ''}`} aria-hidden="true">
      <img src="/assets/fire-emblem-facility-operator.png" alt="" />
    </span>
  );
}

function LoginScreen({ onLogin, externalError = '' }) {
  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [captcha, setCaptcha] = useState('');
  const [captchaCode, setCaptchaCode] = useState(CAPTCHA_CODES[0]);
  const [loginError, setLoginError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (externalError) setLoginError(externalError);
  }, [externalError]);

  function refreshCaptcha() {
    setCaptcha('');
    setCaptchaCode((currentCode) => {
      const currentIndex = CAPTCHA_CODES.indexOf(currentCode);
      return CAPTCHA_CODES[(currentIndex + 1) % CAPTCHA_CODES.length];
    });
  }

  async function submit(event) {
    event.preventDefault();
    const phone = account.replace(/\s/g, '');
    if (!/^1\d{10}$/.test(phone)) {
      setLoginError('请输入正确的 11 位手机号');
      return;
    }
    if (password !== LOGIN_PASSWORD) {
      setLoginError('请输入正确的登录密码');
      return;
    }
    if (captcha.trim().toLowerCase() !== captchaCode.toLowerCase()) {
      setLoginError('验证码不正确，请输入当前显示的验证码');
      return;
    }
    setLoginError('');
    setIsSubmitting(true);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, password }),
      });
      const result = await response.json();
      if (!response.ok) {
        setLoginError(result.message || '登录失败，请稍后重试。');
        return;
      }
      onLogin(result);
    } catch {
      setLoginError('授权服务未连接，请使用 npm run dev 启动系统。');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="login-screen" aria-label="消防行业职业技能鉴定在线考试登录" translate="no">
      <header className="login-brand">
        <FireEmblem />
        <h1>全国消防行业职业技能鉴定在线考试（理论场）</h1>
      </header>
      <section className="login-card" aria-labelledby="login-heading">
        <div className="login-visual" aria-hidden="true"><img src="/assets/login-illustration-hd.png" alt="" /></div>
        <form className="login-form" onSubmit={submit}>
          <h2 id="login-heading">欢迎登录</h2>
          <label className="form-field"><span className="field-icon">⌕</span><input value={account} onChange={(event) => setAccount(event.target.value)} inputMode="tel" autoComplete="off" autoCorrect="off" spellCheck="false" translate="no" maxLength={11} placeholder="请输入手机号" aria-label="手机号" /></label>
          <label className="form-field"><span className="field-icon">♙</span><input value={password} onChange={(event) => setPassword(event.target.value)} type="password" name="internal-tablet-login-password" autoComplete="off" autoCorrect="off" spellCheck="false" translate="no" placeholder="请输入密码" aria-label="密码" /></label>
          <div className="captcha-row">
            <label className="form-field"><span className="field-icon">✥</span><input value={captcha} onChange={(event) => setCaptcha(event.target.value)} autoComplete="off" autoCorrect="off" spellCheck="false" translate="no" placeholder="请输入验证码" aria-label="验证码" /></label>
            <button type="button" className="captcha-code" aria-label="点击更换验证码" title="点击更换验证码" onClick={refreshCaptcha}>{captchaCode}</button>
          </div>
          <p className="login-error" role="alert">{loginError}</p>
          <button className="login-button" type="submit" disabled={isSubmitting}>{isSubmitting ? '验证权限中…' : '登录'}</button>
          <div className="login-links"><button className="help-button" type="button">考生须知</button></div>
        </form>
      </section>
    </main>
  );
}

function HostSelectionModal({ authToken, onSelect }) {
  const [selectedHostId, setSelectedHostId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const selectedHost = selectedHostId ? HOST_QUESTION_BANKS[selectedHostId] : null;

  function openPassword(hostId) {
    setSelectedHostId(hostId);
    setPassword('');
    setError('');
  }

  function closePassword() {
    if (busy) return;
    setSelectedHostId('');
    setPassword('');
    setError('');
  }

  async function verifyPassword(event) {
    event.preventDefault();
    if (!password) {
      setError('请输入主播专属密码。');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/host-access/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ hostId: selectedHostId, password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || '主播身份验证失败。');
      onSelect(selectedHostId, result.hostToken);
    } catch (verifyError) {
      setError(verifyError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="host-selection-screen" aria-labelledby="host-selection-title" translate="no">
      <section className="host-selection-modal" role="dialog" aria-modal="true" aria-labelledby="host-selection-title">
        <p className="host-selection-eyebrow">登录信息已验证</p>
        <h1 id="host-selection-title">主播名单确认</h1>
        <p className="host-selection-intro">请选择本次进入的主播专属试卷，进入后题库将按所选主播独立加载。</p>
        <div className="host-selection-list">
          {Object.entries(HOST_QUESTION_BANKS).map(([id, host]) => (
            <button className="host-selection-option" type="button" key={id} onClick={() => openPassword(id)}>
              <strong>{host.name}</strong>
              <span>{host.description}</span>
              <i>进入试卷</i>
            </button>
          ))}
        </div>
      </section>
      {selectedHost ? (
        <div className="host-password-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closePassword(); }}>
          <form className="host-password-modal" role="dialog" aria-modal="true" aria-labelledby="host-password-title" onSubmit={verifyPassword}>
            <button className="host-password-close" type="button" aria-label="关闭" onClick={closePassword}>×</button>
            <p>主播专属验证</p>
            <h2 id="host-password-title">进入{selectedHost.name}的试卷</h2>
            <span>请输入该主播的独立密码，验证通过后才能读取其专属试卷数据。</span>
            <label>主播密码<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoFocus autoComplete="off" placeholder="请输入主播专属密码" /></label>
            <div className="host-password-error" role="alert">{error}</div>
            <button className="host-password-submit" type="submit" disabled={busy}>{busy ? '验证中…' : '验证并进入试卷'}</button>
          </form>
        </div>
      ) : null}
    </main>
  );
}

function NoticeScreen({ onStart, hostName }) {
  const [agreed, setAgreed] = useState(true);
  return (
    <main className="notice-screen" aria-label="考生须知">
      <header className="notice-topbar">
        <div className="notice-system-name">网络报名模拟系统 <span>——</span> 全国消防行业职业技能鉴定网上模拟理论考试</div>
        <div className="notice-brand-mark"><FireEmblem compact /> 考前模拟题</div>
      </header>
      <section className="notice-content" aria-labelledby="discipline-heading">
        <h1 id="discipline-heading">考场纪律</h1>
        {hostName ? <p className="selected-host-note">本次主播：<strong>{hostName}</strong></p> : null}
        <ol className="discipline-list">{disciplineRules.map((rule, index) => <li key={rule}>{['一', '二', '三', '四', '五', '六', '七', '八'][index]}、{rule}</li>)}</ol>
        <label className="discipline-agreement"><input checked={agreed} onChange={(event) => setAgreed(event.target.checked)} type="checkbox" /><span>我已阅读并同意遵守考场纪律</span></label>
        <button className="start-exam-button" type="button" disabled={!agreed} onClick={onStart}>立即考试</button>
      </section>
    </main>
  );
}

export function AdminScreen({ onBack }) {
  const [adminPassword, setAdminPassword] = useState('');
  const [adminToken, setAdminToken] = useState(() => sessionStorage.getItem('fire-exam-admin-token') || '');
  const [users, setUsers] = useState([]);
  const [hosts, setHosts] = useState([]);
  const [hostPasswords, setHostPasswords] = useState({});
  const [newUser, setNewUser] = useState({ phone: '', name: '', expiresAt: '', enabled: true });
  const [batchText, setBatchText] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function request(path, options = {}) {
    const response = await fetch(path, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
        ...(options.headers || {}),
      },
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || '操作失败，请稍后重试。');
    return data;
  }

  async function loadUsers() {
    try {
      const result = await request('/api/admin/users');
      setUsers(result.users || []);
    } catch (error) {
      sessionStorage.removeItem('fire-exam-admin-token');
      setAdminToken('');
      setMessage(error.message);
    }
  }

  async function loadHosts() {
    try {
      const result = await request('/api/admin/hosts');
      setHosts(result.hosts || []);
    } catch (error) {
      sessionStorage.removeItem('fire-exam-admin-token');
      setAdminToken('');
      setMessage(error.message);
    }
  }

  useEffect(() => {
    if (adminToken) {
      loadUsers();
      loadHosts();
    }
  }, [adminToken]);

  async function login(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: adminPassword }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || '管理员登录失败。');
      sessionStorage.setItem('fire-exam-admin-token', result.token);
      setAdminToken(result.token);
      setAdminPassword('');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function addUser(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      await request('/api/admin/users', { method: 'POST', body: JSON.stringify(newUser) });
      setNewUser({ phone: '', name: '', expiresAt: '', enabled: true });
      setMessage('已开通该手机号的使用权限。');
      await loadUsers();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function importBatch() {
    const rows = batchText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
      const [phone, name = '', expiresAt = ''] = line.split(/[，,\t]/).map((item) => item.trim());
      return { phone, name, expiresAt, enabled: true };
    });
    if (!rows.length) {
      setMessage('请先填写手机号，每行一位学员。');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const result = await request('/api/admin/users/batch', { method: 'POST', body: JSON.stringify({ users: rows }) });
      setBatchText('');
      setMessage(result.invalidRows.length ? `已开通 ${result.saved} 位学员；第 ${result.invalidRows.join('、')} 行格式不正确。` : `已开通 ${result.saved} 位学员。`);
      await loadUsers();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleUser(user) {
    setBusy(true);
    setMessage('');
    try {
      await request(`/api/admin/users/${user.phone}`, { method: 'PATCH', body: JSON.stringify({ enabled: !user.enabled }) });
      setMessage(user.enabled ? '已停用该手机号。' : '已重新开通该手机号。');
      await loadUsers();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveHostPassword(host) {
    const password = hostPasswords[host.id] || '';
    if (password.length < 8) {
      setMessage(`${host.name}的主播密码至少需要 8 位。`);
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      await request(`/api/admin/hosts/${host.id}/password`, { method: 'PUT', body: JSON.stringify({ password }) });
      setHostPasswords((current) => ({ ...current, [host.id]: '' }));
      setMessage(`已更新${host.name}的主播专属密码，原密码立即失效。`);
      await loadHosts();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  function logout() {
    sessionStorage.removeItem('fire-exam-admin-token');
    setAdminToken('');
    setUsers([]);
    setHosts([]);
    setHostPasswords({});
    setMessage('');
  }

  if (!adminToken) {
    return (
      <main className="admin-login-screen" translate="no">
        <section className="admin-login-card" aria-labelledby="admin-login-title">
          <p className="admin-eyebrow">消防设施操作员机考系统</p>
          <h1 id="admin-login-title">权限管理后台</h1>
          <p>登录后可管理手机号权限，并为每位主播设置独立的试卷访问密码。</p>
          <form onSubmit={login}>
            <label>管理员密码<input type="password" value={adminPassword} onChange={(event) => setAdminPassword(event.target.value)} autoComplete="current-password" translate="no" /></label>
            <p className="admin-message" role="alert">{message}</p>
            <button type="submit" disabled={busy}>{busy ? '验证中…' : '进入后台'}</button>
          </form>
          <button className="admin-back-link" type="button" onClick={onBack}>返回学员登录</button>
        </section>
      </main>
    );
  }

  return (
    <main className="admin-screen" translate="no">
      <header className="admin-topbar"><div><p>消防设施操作员机考系统</p><h1>中经机考权限后台</h1></div><div><button type="button" onClick={onBack}>学员登录</button><button type="button" onClick={logout}>退出后台</button></div></header>
      <section className="admin-content">
        <div className="admin-overview"><article><span>已录入学员</span><strong>{users.length}</strong></article><article><span>当前已开通</span><strong>{users.filter((user) => user.enabled).length}</strong></article><article><span>使用方法</span><strong>手机号授权</strong></article></div>
        <div className="admin-workspace">
          <section className="admin-card" aria-labelledby="single-authorize-title"><h2 id="single-authorize-title">单个开通</h2><p>录入手机号后，主播手动输入内部登录密码 <code>yang123456</code> 即可登录。</p><form className="authorize-form" onSubmit={addUser}><label>手机号<input value={newUser.phone} onChange={(event) => setNewUser({ ...newUser, phone: event.target.value })} inputMode="tel" maxLength={11} placeholder="11 位手机号" /></label><label>学员姓名（可选）<input value={newUser.name} onChange={(event) => setNewUser({ ...newUser, name: event.target.value })} placeholder="例如：张同学" /></label><label>有效期（可选）<input value={newUser.expiresAt} onChange={(event) => setNewUser({ ...newUser, expiresAt: event.target.value })} type="date" /></label><button type="submit" disabled={busy}>开通权限</button></form></section>
          <section className="admin-card" aria-labelledby="batch-authorize-title"><h2 id="batch-authorize-title">批量开通</h2><p>每行一位学员，格式：<code>手机号, 姓名, 有效期</code>。姓名和有效期可留空。</p><textarea value={batchText} onChange={(event) => setBatchText(event.target.value)} placeholder={'13900000000, 张同学, 2026-12-31\n13800000000, 李同学'} /><button type="button" onClick={importBatch} disabled={busy}>批量开通</button></section>
        </div>
        <section className="admin-hosts-card" aria-labelledby="host-passwords-title">
          <div className="admin-users-header"><div><h2 id="host-passwords-title">主播专属密码</h2><p>每位主播使用独立密码进入自己的试卷。这里只能重设密码，不显示任何已保存的明文密码。</p></div><button type="button" onClick={loadHosts} disabled={busy}>刷新状态</button></div>
          <div className="admin-host-password-grid">
            {hosts.map((host) => (
              <article key={host.id}>
                <div><strong>{host.name}</strong><span className={`host-password-status ${host.passwordSet ? 'is-set' : ''}`}>{host.passwordSet ? '已设置' : '未设置'}</span></div>
                <label><span>{host.passwordSet ? '输入新密码可直接重设' : '首次设置主播密码'}</span><input type="password" value={hostPasswords[host.id] || ''} onChange={(event) => setHostPasswords((current) => ({ ...current, [host.id]: event.target.value }))} autoComplete="new-password" placeholder="8—72 位字符" /></label>
                <button type="button" onClick={() => saveHostPassword(host)} disabled={busy || !(hostPasswords[host.id] || '')}>{host.passwordSet ? '重设密码' : '设置密码'}</button>
              </article>
            ))}
          </div>
        </section>
        <p className="admin-message admin-message--wide" role="status">{message}</p>
        <section className="admin-users-card" aria-labelledby="authorized-users-title"><div className="admin-users-header"><div><h2 id="authorized-users-title">已授权手机号</h2><p>停用后，该手机号无法再登录；已到有效期的账号也会自动禁止进入考试。</p></div><button type="button" onClick={loadUsers} disabled={busy}>刷新列表</button></div><div className="admin-table-wrap"><table><thead><tr><th>手机号</th><th>学员</th><th>有效期</th><th>状态</th><th>操作</th></tr></thead><tbody>{users.length ? users.map((user) => <tr key={user.phone}><td>{user.phone}</td><td>{user.name || '—'}</td><td>{user.expiresAt || '长期有效'}</td><td><span className={`access-status ${user.enabled ? 'is-enabled' : 'is-disabled'}`}>{user.enabled ? '已开通' : '已停用'}</span></td><td><button type="button" className="access-toggle" onClick={() => toggleUser(user)} disabled={busy}>{user.enabled ? '停用' : '开通'}</button></td></tr>) : <tr><td colSpan="5" className="empty-users">暂未开通任何学员，请从上方录入手机号。</td></tr>}</tbody></table></div></section>
      </section>
    </main>
  );
}

function QuestionNumberCard({ questions, activeQuestion, answers, markedQuestions, onSelect, questionIds, title = '答题卡' }) {
  const includedIds = new Set(questionIds);
  return (
    <aside className="question-number-card" aria-label="答题卡">
      <h2>{title}</h2>
      <div className="answer-card-scroll" aria-label="题型答题卡，可上下滚动查看">
        {EXAM_SECTIONS.map((section) => {
          const sectionQuestions = questions.filter((question) => question.sectionId === section.id && includedIds.has(question.id));
          if (!sectionQuestions.length) return null;
          return (
            <section className="answer-card-section" key={section.id} aria-labelledby={`answer-section-${section.id}`}>
              <h3 id={`answer-section-${section.id}`}>{section.label}(共{section.count}题，合计{section.totalScore}分)</h3>
              <div className="answer-grid">
                {sectionQuestions.map((question) => {
                  const answered = isAnswered(answers[question.id]);
                  const marked = markedQuestions?.has(question.id);
                  return <button key={question.id} type="button" className={`question-number ${answered ? 'is-answered' : ''} ${activeQuestion === question.id ? 'is-current' : ''} ${marked ? 'is-marked' : ''}`} onClick={() => onSelect(question.id)} aria-label={`第 ${question.id} 题${marked ? '，已标记' : ''}`}>{question.id}</button>;
                })}
              </div>
            </section>
          );
        })}
      </div>
      <div className="answer-legend" aria-label="题目状态说明"><span><i className="legend-square legend-square--unanswered" />未答</span><span><i className="legend-square legend-square--answered" />已答</span></div>
    </aside>
  );
}

function QuestionItem({ question, answer, isActive, onAnswer, showAnswers = false }) {
  const isMultiple = question.type === 'multiple';
  const correctAnswer = Array.isArray(question.correct) ? question.correct.join('、') : question.correct;
  const userAnswer = Array.isArray(answer) ? answer.join('、') : answer;
  return (
    <article id={`question-${question.id}`} data-question-id={question.id} className={`question-item ${isActive ? 'is-active-question' : ''}`}>
      <p className="question-stem"><strong>{question.id}.</strong>{question.stem}</p>
      <div className="option-list" role="radiogroup" aria-label={`第${question.id}题选项`}>
        {question.options.map((option) => {
          const checked = isMultiple ? (answer || []).includes(option) : answer === option;
          return <label className="exam-option" key={option}><input type={isMultiple ? 'checkbox' : 'radio'} name={`question-${question.id}`} checked={checked} disabled={showAnswers} onChange={() => onAnswer(question, option)} /><span>{option}</span></label>;
        })}
      </div>
      {showAnswers ? <div className="review-feedback"><p className="review-answer">正确答案：{correctAnswer}　你的答案：{isAnswered(answer) ? userAnswer : '未作答'}</p>{question.analysis ? <p className="review-analysis">解析：{question.analysis}</p> : null}</div> : null}
    </article>
  );
}

function QuestionPanel({ questionsById, activeQuestion, answers, onAnswer, showAnswers = false, fontSizeStep = 0, onFontSizeChange }) {
  const scrollAreaRef = useRef(null);
  const currentQuestion = questionsById.get(activeQuestion);
  const currentSection = EXAM_SECTIONS.find((section) => section.id === currentQuestion?.sectionId);

  useEffect(() => {
    if (scrollAreaRef.current) scrollAreaRef.current.scrollTop = 0;
  }, [activeQuestion]);

  function increaseFontSize() {
    onFontSizeChange((current) => Math.min(current + 2, 16));
  }

  function decreaseFontSize() {
    onFontSizeChange((current) => Math.max(current - 2, -8));
  }

  return (
    <section className="question-panel" style={{ '--question-font-adjust': `${fontSizeStep}px` }} aria-label="试题内容">
      <header className="question-panel-header">
        <h1>{EXAM_TITLE}</h1>
        <p className="font-size-control">
          <span>字体：</span>
          <span className="font-size-options" aria-label="题目字号连续调节">
            <button type="button" className={fontSizeStep > 0 ? 'is-active' : ''} aria-label="放大题目字号" title="放大题目字号" onClick={increaseFontSize}>大</button>
            <button type="button" className={fontSizeStep === 0 ? 'is-active' : ''} aria-label="恢复默认字号" title="恢复默认字号" onClick={() => onFontSizeChange(0)}>中</button>
            <button type="button" className={fontSizeStep < 0 ? 'is-active' : ''} aria-label="缩小题目字号" title="缩小题目字号" onClick={decreaseFontSize}>小</button>
          </span>
        </p>
      </header>
      <div className="question-scroll-area question-scroll-area--single" ref={scrollAreaRef} aria-label="当前试题">
        {currentQuestion && currentSection ? <section className="question-section question-section--single">
          <h2>{currentSection.label}（共{currentSection.count}题，合计{currentSection.totalScore}分）</h2>
          <QuestionItem question={currentQuestion} answer={answers[currentQuestion.id]} isActive onAnswer={onAnswer} showAnswers={showAnswers} />
        </section> : null}
      </div>
    </section>
  );
}

function FullPageAnnotation({ active, onToggle, annotationKey }) {
  const drawingRef = useRef(false);
  const strokeIdRef = useRef(0);
  const [strokes, setStrokes] = useState([]);

  useEffect(() => {
    drawingRef.current = false;
    setStrokes([]);
  }, [annotationKey]);

  function getPoint(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function beginDrawing(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    const point = getPoint(event);
    drawingRef.current = true;
    const id = ++strokeIdRef.current;
    drawingRef.current = id;
    event.currentTarget.setPointerCapture(event.pointerId);
    setStrokes((previous) => [...previous, { id, points: [point, { x: point.x + .01, y: point.y + .01 }] }]);
  }

  function continueDrawing(event) {
    if (!drawingRef.current) return;
    event.preventDefault();
    const nextPoint = getPoint(event);
    setStrokes((previous) => previous.map((stroke) => stroke.id === drawingRef.current ? { ...stroke, points: [...stroke.points, nextPoint] } : stroke));
  }

  function endDrawing(event) {
    drawingRef.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }

  function clearAnnotation() {
    drawingRef.current = false;
    setStrokes([]);
  }

  return (
    <>
      <svg key={annotationKey} className={`full-page-annotation-layer ${active ? 'is-active' : ''}`} aria-label="全页红色手写批注区域" aria-hidden={!active} onPointerDown={beginDrawing} onPointerMove={continueDrawing} onPointerUp={endDrawing} onPointerCancel={endDrawing} onLostPointerCapture={endDrawing}>
        {strokes.map((stroke) => <polyline key={stroke.id} points={stroke.points.map((point) => `${point.x},${point.y}`).join(' ')} fill="none" stroke="#d63742" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />)}
      </svg>
      <aside className="page-annotation-toolbar" aria-label="全页批注工具">
        <button type="button" className={`page-annotation-button ${active ? 'is-active' : ''}`} aria-label={active ? '关闭全页批注' : '开启全页批注'} aria-pressed={active} title={active ? '关闭批注' : '开启批注'} onClick={() => onToggle(!active)}><PencilSimple weight={active ? 'fill' : 'regular'} aria-hidden="true" /></button>
        <button type="button" className="page-annotation-button" aria-label="清空全页批注" title="清空批注" onClick={clearAnnotation} disabled={!strokes.length}><Trash weight="regular" aria-hidden="true" /></button>
      </aside>
    </>
  );
}

function CandidatePanel({ progress, onSubmit }) {
  return (
    <aside className="candidate-panel" aria-label="考生信息">
      <img className="candidate-photo" src="/assets/candidate-photo.png" alt="考生证件照" />
      <div className="candidate-info"><p>考生姓名： 1199767</p><p>身份证号： 000000000000000000</p></div>
      <section className="time-section"><h2>剩余时间</h2><strong className="exam-countdown">{formatRemainingTime(progress.remainingSeconds)}</strong></section>
      <section className="progress-section"><h2>当前进度</h2><div className="progress-track"><i style={{ width: `${progress.percent}%` }} /></div><small>{progress.answered}/200</small></section>
      <p className="auto-submit-note">注意：时间结束后，若还没答完考题，系统自动交卷</p>
      <button type="button" className="submit-paper-button" onClick={onSubmit}>交卷</button>
    </aside>
  );
}

function TabletActionBar({ canGoPrevious, canGoNext, isMarked, onPrevious, onNext, onToggleMark, onOpenCalculator }) {
  return (
    <nav className="tablet-action-bar" aria-label="答题操作">
      <div className="tablet-action-bar__questions">
        <button type="button" className="tablet-action-button tablet-action-button--secondary" disabled={!canGoPrevious} onClick={onPrevious}><ArrowLeft weight="bold" aria-hidden="true" />上一题</button>
        <button type="button" className="tablet-action-button tablet-action-button--primary" disabled={!canGoNext} onClick={onNext}>下一题<ArrowRight weight="bold" aria-hidden="true" /></button>
      </div>
      <div className="tablet-action-bar__tools">
        <button type="button" className={`tablet-action-button tablet-action-button--outline ${isMarked ? 'is-active' : ''}`} onClick={onToggleMark}><Flag weight={isMarked ? 'fill' : 'bold'} aria-hidden="true" />{isMarked ? '已标记' : '标记'}</button>
        <button type="button" className="tablet-action-button tablet-action-button--outline" onClick={onOpenCalculator}><Calculator weight="bold" aria-hidden="true" />计算器</button>
      </div>
    </nav>
  );
}

function CalculatorModal({ onClose }) {
  const [expression, setExpression] = useState('');
  const [result, setResult] = useState('0');
  const keys = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '0', '.', '(', ')', '+'];

  function append(value) {
    const normalised = value === '÷' ? '/' : value === '×' ? '*' : value === '−' ? '-' : value;
    setExpression((previous) => `${previous}${normalised}`.slice(0, 48));
  }

  function calculate() {
    if (!expression || !/^[0-9+\-*/().\s]+$/.test(expression)) return;
    try {
      const value = Function(`'use strict'; return (${expression})`)();
      if (Number.isFinite(value)) setResult(String(Number(value.toFixed(8))));
    } catch {
      setResult('错误');
    }
  }

  return (
    <div className="calculator-backdrop" role="presentation">
      <section className="calculator-modal" role="dialog" aria-modal="true" aria-labelledby="calculator-title">
        <header><h2 id="calculator-title">计算器</h2><button type="button" aria-label="关闭计算器" onClick={onClose}><X weight="bold" /></button></header>
        <output className="calculator-display" aria-live="polite"><small>{expression || '0'}</small><strong>{result}</strong></output>
        <div className="calculator-keys">
          {keys.map((key) => <button key={key} type="button" onClick={() => append(key)}>{key}</button>)}
          <button type="button" className="calculator-key--clear" onClick={() => { setExpression(''); setResult('0'); }}>清除</button>
          <button type="button" onClick={() => setExpression((previous) => previous.slice(0, -1))}>退格</button>
          <button type="button" className="calculator-key--equals" onClick={calculate}>=</button>
        </div>
      </section>
    </div>
  );
}

function SubmitConfirmModal({ unanswered, onCancel, onConfirm }) {
  return (
    <div className="exam-modal-backdrop" role="presentation">
      <section className="submit-confirm-modal" role="dialog" aria-modal="true" aria-labelledby="submit-confirm-title">
        <h2 id="submit-confirm-title">确认交卷</h2>
        <p>当前还有 <strong>{unanswered}</strong> 道题未作答，确定提交试卷吗？</p>
        <div className="modal-actions"><button type="button" className="modal-cancel-button" onClick={onCancel}>继续答题</button><button type="button" className="modal-confirm-button" onClick={onConfirm}>确认交卷</button></div>
      </section>
    </div>
  );
}

function ScoreBoardModal({ score, onClose, onRestart, onReview, onOpenPaperTwo }) {
  const [actionMessage, setActionMessage] = useState('');

  function openWrongAction(mode) {
    if (!onReview(mode)) setActionMessage('当前没有错题可供查看或重做。');
  }

  return (
    <div className="exam-modal-backdrop score-board-backdrop" role="presentation">
      <section className="score-board-modal" role="dialog" aria-modal="true" aria-labelledby="score-board-title">
        <div className="score-board-ribbon" id="score-board-title">成 绩</div>
        <button type="button" className="score-board-close" aria-label="关闭成绩面板" onClick={onClose}>×</button>
        <table className="score-table">
          <thead><tr><th>题型</th><th>总题数</th><th>总分</th><th>答对题数</th><th>答错题数</th><th>未作答</th><th>用户得分</th></tr></thead>
          <tbody>
            {score.sections.map((row) => <tr key={row.id}><th>{row.label}</th><td>{row.count}</td><td>{row.totalScore}</td><td>{row.correct}</td><td>{row.wrong}</td><td>{row.unanswered}</td><td>{row.score}</td></tr>)}
            <tr className="score-total-row"><th>合计</th><td>200</td><td>100</td><td>{score.correct}</td><td>{score.wrong}</td><td>{score.unanswered}</td><td>{score.totalScore}</td></tr>
          </tbody>
        </table>
        <div className="score-rules"><p>单选题：每题0.5分，答对得0.5分</p><p>多选题：每题0.5分，选错不得分，全部选对得0.5分</p><p>判断题：每题0.5分，答对得0.5分</p><strong>{score.pass ? `恭喜您！正确率${score.accuracy}%，考试合格！` : `本次正确率${score.accuracy}%，请继续练习！`}</strong></div>
        {actionMessage ? <p className="score-action-hint" role="status">{actionMessage}</p> : null}
        <div className="score-board-actions"><button type="button" onClick={() => openWrongAction('redo')}>错题重做</button><button type="button" onClick={() => onReview('all')}>全部答案</button><button type="button" onClick={() => openWrongAction('wrongAnswers')}>错题答案</button><button type="button" onClick={onOpenPaperTwo}>密卷二</button><button type="button" onClick={onRestart}>再练一次</button></div>
      </section>
    </div>
  );
}

function ExamScreen({ questions, onOpenPaperTwo }) {
  const allQuestionIds = useMemo(() => questions.map((question) => question.id), [questions]);
  const questionsById = useMemo(() => new Map(questions.map((question) => [question.id, question])), [questions]);
  const [activeQuestion, setActiveQuestion] = useState(() => questions[0]?.id || 1);
  const [answers, setAnswers] = useState({});
  const [remainingSeconds, setRemainingSeconds] = useState(EXAM_DURATION_SECONDS);
  const [modal, setModal] = useState(null);
  const [submitted, setSubmitted] = useState(false);
  const [review, setReview] = useState(null);
  const [markedQuestions, setMarkedQuestions] = useState(() => new Set());
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const [questionFontSizeStep, setQuestionFontSizeStep] = useState(0);
  const [annotationActive, setAnnotationActive] = useState(false);
  const scopedQuestionIds = review?.questionIds || allQuestionIds;
  const activeQuestionIndex = scopedQuestionIds.indexOf(activeQuestion);
  const answered = useMemo(() => Object.values(answers).filter(isAnswered).length, [answers]);
  const score = useMemo(() => {
    const sections = EXAM_SECTIONS.map((section) => {
      const sectionQuestions = questions.filter((question) => question.sectionId === section.id);
      const complete = sectionQuestions.filter((question) => isAnswered(answers[question.id]));
      const correct = complete.filter((question) => isCorrectAnswer(question, answers[question.id])).length;
      const wrong = complete.length - correct;
      return { ...section, correct, wrong, unanswered: section.count - complete.length, score: Number((correct * .5).toFixed(1)) };
    });
    const correct = sections.reduce((total, section) => total + section.correct, 0);
    const wrong = sections.reduce((total, section) => total + section.wrong, 0);
    const unanswered = sections.reduce((total, section) => total + section.unanswered, 0);
    const totalScore = Number((correct * .5).toFixed(1));
    return { sections, correct, wrong, unanswered, totalScore, accuracy: ((correct / questions.length) * 100).toFixed(1), pass: totalScore >= 60 };
  }, [answers, questions]);

  useEffect(() => {
    if (submitted) return undefined;
    const timer = window.setInterval(() => setRemainingSeconds((previous) => Math.max(0, previous - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [submitted]);

  function chooseAnswer(question, option) {
    if (review?.showAnswers) return;
    if (question.type === 'multiple') {
      setAnswers((previous) => {
        const selected = previous[question.id] || [];
        const next = selected.includes(option) ? selected.filter((item) => item !== option) : [...selected, option];
        return { ...previous, [question.id]: next };
      });
      return;
    }
    setAnswers((previous) => ({ ...previous, [question.id]: option }));
  }

  function goToOffset(offset) {
    const nextQuestionId = scopedQuestionIds[activeQuestionIndex + offset];
    if (nextQuestionId) setActiveQuestion(nextQuestionId);
  }

  function toggleCurrentQuestionMark() {
    setMarkedQuestions((previous) => {
      const next = new Set(previous);
      if (next.has(activeQuestion)) next.delete(activeQuestion);
      else next.add(activeQuestion);
      return next;
    });
  }

  function confirmSubmit() {
    setSubmitted(true);
    setModal('score');
  }

  function restartExam() {
    setAnswers({});
    setActiveQuestion(allQuestionIds[0] || 1);
    setRemainingSeconds(EXAM_DURATION_SECONDS);
    setSubmitted(false);
    setReview(null);
    setMarkedQuestions(new Set());
    setCalculatorOpen(false);
    setQuestionFontSizeStep(0);
    setAnnotationActive(false);
    setModal(null);
  }

  function openReview(mode) {
    const wrongQuestionIds = questions.filter((question) => {
      const answer = answers[question.id];
      return isAnswered(answer) && !isCorrectAnswer(question, answer);
    }).map((question) => question.id);
    const questionIds = mode === 'all' ? allQuestionIds : wrongQuestionIds;
    if (!questionIds.length) return false;

    if (mode === 'redo') {
      setAnswers((previous) => {
        const next = { ...previous };
        questionIds.forEach((id) => delete next[id]);
        return next;
      });
    }

    setReview({
      questionIds,
      title: mode === 'all' ? '全部答案' : mode === 'wrongAnswers' ? '错题答案' : '错题重做',
      showAnswers: mode !== 'redo',
    });
    setActiveQuestion(questionIds[0]);
    setSubmitted(mode === 'redo' ? false : true);
    setModal(null);
    return true;
  }

  return (
    <main className="exam-screen" aria-label="消防设施操作员在线模拟考试">
      <header className="exam-topbar">全国消防设施操作员职业技能理论模拟考试</header>
      <header className="tablet-exam-masthead" aria-label="机考系统标题">
        <h1>中级消防《监控／维保》<strong>机考母题</strong></h1>
        <div className="tablet-exam-subbar"><p>中级消防设施操作员理论考试系统 <small>（全国鉴定站）</small></p><span>全国消防设施操作员(中级)技能鉴定理论在线考试</span></div>
      </header>
      <div className="exam-layout">
        <QuestionNumberCard questions={questions} activeQuestion={activeQuestion} answers={answers} markedQuestions={markedQuestions} onSelect={setActiveQuestion} questionIds={scopedQuestionIds} title={review?.title} />
        <QuestionPanel questionsById={questionsById} activeQuestion={activeQuestion} answers={answers} onAnswer={chooseAnswer} showAnswers={review?.showAnswers} fontSizeStep={questionFontSizeStep} onFontSizeChange={setQuestionFontSizeStep} />
        <CandidatePanel progress={{ answered, percent: Math.min((answered / 200) * 100, 100), remainingSeconds }} onSubmit={() => setModal('confirm')} />
      </div>
      <TabletActionBar canGoPrevious={activeQuestionIndex > 0} canGoNext={activeQuestionIndex >= 0 && activeQuestionIndex < scopedQuestionIds.length - 1} isMarked={markedQuestions.has(activeQuestion)} onPrevious={() => goToOffset(-1)} onNext={() => goToOffset(1)} onToggleMark={toggleCurrentQuestionMark} onOpenCalculator={() => setCalculatorOpen(true)} />
      <FullPageAnnotation active={annotationActive} onToggle={setAnnotationActive} annotationKey={activeQuestion} />
      {modal === 'confirm' ? <SubmitConfirmModal unanswered={score.unanswered} onCancel={() => setModal(null)} onConfirm={confirmSubmit} /> : null}
      {modal === 'score' ? <ScoreBoardModal score={score} onClose={() => setModal(null)} onRestart={restartExam} onReview={openReview} onOpenPaperTwo={onOpenPaperTwo} /> : null}
      {calculatorOpen ? <CalculatorModal onClose={() => setCalculatorOpen(false)} /> : null}
    </main>
  );
}

export default function App() {
  const [screen, setScreen] = useState('login');
  const [selectedHostId, setSelectedHostId] = useState(null);
  const [selectedHostToken, setSelectedHostToken] = useState('');
  const [loginSession, setLoginSession] = useState(null);
  const [sessionError, setSessionError] = useState('');
  const [activeExamQuestions, setActiveExamQuestions] = useState(null);
  const [paperTwoExamQuestions, setPaperTwoExamQuestions] = useState(null);
  const [activeExamPaperId, setActiveExamPaperId] = useState('1');
  const [examRunId, setExamRunId] = useState(0);
  const selectedHost = selectedHostId ? HOST_QUESTION_BANKS[selectedHostId] : null;

  useEffect(() => {
    if (!loginSession?.token || screen === 'login') return undefined;
    let stopped = false;
    async function verifySession() {
      try {
        const response = await fetch('/api/auth/session', { headers: { Authorization: `Bearer ${loginSession.token}` } });
        if (!response.ok && !stopped) {
          const result = await response.json().catch(() => ({}));
          setLoginSession(null);
          setSelectedHostId(null);
          setSelectedHostToken('');
          setActiveExamQuestions(null);
          setPaperTwoExamQuestions(null);
          setSessionError(result.message || '登录状态已失效，请重新登录。');
          setScreen('login');
        }
      } catch {
        // 短暂网络波动不主动退出，下一次轮询继续验证。
      }
    }
    verifySession();
    const timer = window.setInterval(verifySession, 5000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [loginSession?.token, screen]);

  function chooseHost(hostId, hostToken) {
    setSelectedHostId(hostId);
    setSelectedHostToken(hostToken);
    setActiveExamQuestions(null);
    setPaperTwoExamQuestions(null);
    setActiveExamPaperId('1');
    setScreen('workspace');
  }

  function finishLogin(result) {
    setLoginSession(result);
    setSessionError('');
    setScreen('host');
  }

  function enterExam(questions, paperId = '1', paperTwoQuestions = null) {
    setActiveExamQuestions(questions);
    setPaperTwoExamQuestions(paperTwoQuestions || questions);
    setActiveExamPaperId(paperId);
    setExamRunId((value) => value + 1);
    setScreen('exam');
  }

  function openPaperTwo() {
    if (!paperTwoExamQuestions) return;
    setActiveExamQuestions(paperTwoExamQuestions);
    setActiveExamPaperId('2');
    setExamRunId((value) => value + 1);
  }

  return <InternalTabletGate><div className="app-viewport" translate="no"><div className="machine-exam-canvas">{screen === 'login' ? <LoginScreen onLogin={finishLogin} externalError={sessionError} /> : null}{screen === 'host' ? <HostSelectionModal authToken={loginSession?.token || ''} onSelect={chooseHost} /> : null}{screen === 'workspace' && selectedHost ? <QuestionWorkspace hostId={selectedHostId} host={selectedHost} authToken={loginSession?.token || ''} hostToken={selectedHostToken} onEnterExam={enterExam} /> : null}{screen === 'notice' ? <NoticeScreen hostName={selectedHost?.name} onStart={() => setScreen('exam')} /> : null}{screen === 'exam' && selectedHost ? <ExamScreen key={`${selectedHostId}-${activeExamPaperId}-${examRunId}`} questions={activeExamQuestions || selectedHost.questions} onOpenPaperTwo={openPaperTwo} /> : null}</div></div></InternalTabletGate>;
}
