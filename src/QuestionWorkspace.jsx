import { useEffect, useMemo, useState } from 'react';
import { ArrowRight } from '@phosphor-icons/react/dist/csr/ArrowRight';
import { BookOpenText } from '@phosphor-icons/react/dist/csr/BookOpenText';
import { CheckCircle } from '@phosphor-icons/react/dist/csr/CheckCircle';
import { FileText } from '@phosphor-icons/react/dist/csr/FileText';
import { MagnifyingGlass } from '@phosphor-icons/react/dist/csr/MagnifyingGlass';
import { Star } from '@phosphor-icons/react/dist/csr/Star';
import { WarningCircle } from '@phosphor-icons/react/dist/csr/WarningCircle';
import { X } from '@phosphor-icons/react/dist/csr/X';
import { QUESTION_BATCHES, createDefaultPaper, withQuestionSource } from './data/question-batches';

const QUESTION_TYPES = [
  { id: 'all', label: '全部' },
  { id: 'single', label: '单选题' },
  { id: 'multiple', label: '多选题' },
  { id: 'judge', label: '判断题' },
];

const SLOT_RULES = {
  single: { label: '单选题', start: 1, end: 100 },
  multiple: { label: '多选题', start: 101, end: 140 },
  judge: { label: '判断题', start: 141, end: 200 },
};

const ALL_SLOTS = Array.from({ length: 200 }, (_, index) => index + 1);

function getSlotType(slot) {
  if (slot <= 100) return 'single';
  if (slot <= 140) return 'multiple';
  return 'judge';
}

function QuestionPreview({ question, showFavorite, onFavorite }) {
  return (
    <article className="library-question-card">
      <div className="library-question-meta">
        <span>{question.sourceBatchName}</span>
        <i>{SLOT_RULES[question.type]?.label}</i>
        {question.id ? <small>{showFavorite ? `原题号 ${question.sourceQuestionId}` : `试卷题号 ${question.id}`}</small> : null}
      </div>
      <p className="library-question-stem">{question.stem}</p>
      <div className="library-question-options">
        {question.options.map((option) => <span key={option}>{option}</span>)}
      </div>
      {showFavorite ? (
        <button className="favorite-question-button" type="button" onClick={() => onFavorite(question)}>
          <Star size={17} weight="regular" />收藏到我的试卷
        </button>
      ) : null}
    </article>
  );
}

function SlotSelectionModal({ question, papers, onClose, onConfirm }) {
  const [selectedPaperId, setSelectedPaperId] = useState('1');
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const rule = SLOT_RULES[question.type];

  function chooseSlot(slot) {
    if (getSlotType(slot) !== question.type) {
      const attempted = SLOT_RULES[getSlotType(slot)];
      setSelectedSlot(null);
      setError(`题型不匹配：${rule.label}只能放入 ${rule.start}–${rule.end} 号，不能放入${attempted.label}号段。`);
      return;
    }
    setError('');
    setSelectedSlot(slot);
  }

  async function confirm() {
    if (!selectedSlot) {
      setError(`请先选择 ${rule.start}–${rule.end} 号中的一个题号。`);
      return;
    }
    setSaving(true);
    try {
      await onConfirm(selectedSlot, selectedPaperId);
    } catch (saveError) {
      setError(saveError.message || '保存失败，请稍后重试。');
      setSaving(false);
    }
  }

  return (
    <div className="slot-modal-backdrop">
      <section className="slot-selection-modal" role="dialog" aria-modal="true" aria-labelledby="slot-modal-title">
        <header>
          <div><h2 id="slot-modal-title">选择试卷及题号</h2><p>当前为{rule.label}，只能选择 {rule.start}–{rule.end} 号。</p></div>
          <button type="button" aria-label="关闭" onClick={onClose}><X size={20} /></button>
        </header>
        <div className="slot-paper-tabs" aria-label="目标试卷">
          <button type="button" className={selectedPaperId === '1' ? 'is-selected' : ''} onClick={() => { setSelectedPaperId('1'); setSelectedSlot(null); setError(''); }}>我的试卷</button>
          <button type="button" className={selectedPaperId === '2' ? 'is-selected' : ''} onClick={() => { setSelectedPaperId('2'); setSelectedSlot(null); setError(''); }}>我的试卷二</button>
        </div>
        <div className="slot-number-grid" aria-label="试卷题号选择">
          {ALL_SLOTS.map((slot) => {
            const compatible = getSlotType(slot) === question.type;
            const occupied = Boolean(papers[selectedPaperId][slot - 1]);
            return (
              <button
                type="button"
                key={slot}
                className={`${compatible ? 'is-compatible' : 'is-incompatible'} ${selectedSlot === slot ? 'is-selected' : ''}`}
                onClick={() => chooseSlot(slot)}
                title={occupied ? `将替换当前第 ${slot} 题` : `放入第 ${slot} 题`}
              >{slot}</button>
            );
          })}
        </div>
        <div className={`slot-modal-message ${error ? 'is-error' : ''}`} role="alert">
          {error ? <><WarningCircle size={17} />{error}</> : selectedSlot ? <><CheckCircle size={17} />将替换“{selectedPaperId === '2' ? '我的试卷二' : '我的试卷'}”第 {selectedSlot} 题</> : <span>选择目标试卷和有效题号后确认收藏</span>}
        </div>
        <footer><button className="slot-cancel-button" type="button" onClick={onClose}>取消</button><button className="slot-confirm-button" type="button" onClick={confirm} disabled={saving}>{saving ? '保存中…' : '确认收藏'}</button></footer>
      </section>
    </div>
  );
}

export default function QuestionWorkspace({ hostId, host, authToken, hostToken, onEnterExam }) {
  const defaultPaper = useMemo(() => createDefaultPaper(host.questions, host.defaultBatchId), [host]);
  const [activeView, setActiveView] = useState('library');
  const [selectedBatchId, setSelectedBatchId] = useState('all');
  const [selectedType, setSelectedType] = useState('all');
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(12);
  const [paperOneQuestions, setPaperOneQuestions] = useState(defaultPaper);
  const [paperTwoQuestions, setPaperTwoQuestions] = useState(defaultPaper);
  const [pendingFavorite, setPendingFavorite] = useState(null);
  const [status, setStatus] = useState({ loading: true, message: '' });

  const libraryQuestions = useMemo(() => QUESTION_BATCHES.flatMap((batch) => batch.questions.map((question) => withQuestionSource(question, batch))), []);
  const filteredQuestions = useMemo(() => {
    const source = activeView === 'library' ? libraryQuestions : activeView === 'paper2' ? paperTwoQuestions : paperOneQuestions;
    const keyword = query.trim().toLowerCase();
    return source.filter((question) => {
      if (selectedBatchId !== 'all' && question.sourceBatchId !== selectedBatchId) return false;
      if (selectedType !== 'all' && question.type !== selectedType) return false;
      if (!keyword) return true;
      return `${question.stem} ${question.options.join(' ')}`.toLowerCase().includes(keyword);
    });
  }, [activeView, libraryQuestions, paperOneQuestions, paperTwoQuestions, query, selectedBatchId, selectedType]);

  useEffect(() => {
    const controller = new AbortController();
    async function loadPapers() {
      try {
        const requestOptions = { headers: { Authorization: `Bearer ${authToken}`, 'X-Host-Token': hostToken }, signal: controller.signal };
        const [paperOneResponse, paperTwoResponse] = await Promise.all([
          fetch(`/api/host-papers/${hostId}`, requestOptions),
          fetch(`/api/host-papers/${hostId}/2`, requestOptions),
        ]);
        const [paperOneResult, paperTwoResult] = await Promise.all([paperOneResponse.json(), paperTwoResponse.json()]);
        if (!paperOneResponse.ok) throw new Error(paperOneResult.message || '读取主播试卷失败。');
        if (!paperTwoResponse.ok) throw new Error(paperTwoResult.message || '读取主播试卷二失败。');
        if (Array.isArray(paperOneResult.paper?.questions) && paperOneResult.paper.questions.length === 200) setPaperOneQuestions(paperOneResult.paper.questions);
        if (Array.isArray(paperTwoResult.paper?.questions) && paperTwoResult.paper.questions.length === 200) setPaperTwoQuestions(paperTwoResult.paper.questions);
        const savedCount = Number(Boolean(paperOneResult.paper)) + Number(Boolean(paperTwoResult.paper));
        setStatus({ loading: false, message: savedCount ? `已读取 ${savedCount} 套主播独立试卷` : '当前使用主播初始试卷' });
      } catch (error) {
        if (error.name === 'AbortError') return;
        setStatus({ loading: false, message: '未连接到试卷存档服务，当前显示初始试卷。' });
      }
    }
    loadPapers();
    return () => controller.abort();
  }, [authToken, hostId, hostToken]);

  useEffect(() => setVisibleCount(12), [activeView, query, selectedBatchId, selectedType]);

  const activePaperQuestions = activeView === 'paper2' ? paperTwoQuestions : paperOneQuestions;
  const activePaperName = activeView === 'paper2' ? '我的试卷二' : '我的试卷';
  const sectionCounts = useMemo(() => Object.fromEntries(Object.keys(SLOT_RULES).map((type) => [type, activePaperQuestions.filter((question) => question.type === type).length])), [activePaperQuestions]);

  async function saveFavorite(slot, targetPaperId) {
    const replacement = { ...pendingFavorite, id: slot, sectionId: pendingFavorite.type };
    const targetPaper = targetPaperId === '2' ? paperTwoQuestions : paperOneQuestions;
    const targetPaperName = targetPaperId === '2' ? '我的试卷二' : '我的试卷';
    const nextPaper = targetPaper.map((question, index) => index === slot - 1 ? replacement : question);
    const response = await fetch(`/api/host-papers/${hostId}${targetPaperId === '2' ? '/2' : ''}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}`, 'X-Host-Token': hostToken },
      body: JSON.stringify({ questions: nextPaper }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || '保存主播试卷失败。');
    if (targetPaperId === '2') setPaperTwoQuestions(result.paper.questions);
    else setPaperOneQuestions(result.paper.questions);
    setStatus({ loading: false, message: `已收藏到“${targetPaperName}”第 ${slot} 题` });
    setPendingFavorite(null);
  }

  function switchView(view) {
    setActiveView(view);
    setSelectedBatchId('all');
    setSelectedType('all');
    setQuery('');
  }

  return (
    <main className="question-workspace" translate="no">
      <header className="workspace-topbar">
        <div><span>当前主播</span><strong>{host.name}</strong><small>{status.loading ? '正在读取独立试卷…' : status.message}</small></div>
        <button type="button" onClick={() => onEnterExam(activePaperQuestions, activeView === 'paper2' ? '2' : '1', paperTwoQuestions)} disabled={status.loading}>进入系统<ArrowRight size={19} weight="bold" /></button>
      </header>
      <div className="workspace-shell">
        <nav className="workspace-sidebar" aria-label="题库模块">
          <button className={activeView === 'library' ? 'is-active' : ''} type="button" onClick={() => switchView('library')}><BookOpenText size={22} />总题库</button>
          <button className={activeView === 'paper1' ? 'is-active' : ''} type="button" onClick={() => switchView('paper1')}><FileText size={22} />我的试卷</button>
          <button className={activeView === 'paper2' ? 'is-active' : ''} type="button" onClick={() => switchView('paper2')}><FileText size={22} />我的试卷二</button>
          <div className="workspace-batch-list"><h2>导入记录</h2>{QUESTION_BATCHES.map((batch) => <button key={batch.id} type="button" className={selectedBatchId === batch.id ? 'is-current' : ''} onClick={() => setSelectedBatchId(batch.id)}><strong>{batch.name}</strong><span>{batch.questions.length} 题 · {batch.importedAt}</span></button>)}</div>
        </nav>
        <section className="workspace-content">
          <div className="workspace-title-row"><div><h1>{activeView === 'library' ? '总题库' : activePaperName}</h1><p>{activeView === 'library' ? '按导入批次浏览题目，可选择收藏到两套主播独立试卷。' : `当前主播的“${activePaperName}”共 200 道题，与其他主播及另一套试卷相互独立。`}</p></div><strong>{filteredQuestions.length} 道题</strong></div>
          <div className="workspace-filters">
            <label>题库批次<select value={selectedBatchId} onChange={(event) => setSelectedBatchId(event.target.value)}><option value="all">全部批次</option>{QUESTION_BATCHES.map((batch) => <option key={batch.id} value={batch.id}>{batch.name}</option>)}</select></label>
            <div className="workspace-type-tabs" aria-label="题目类型">{QUESTION_TYPES.map((type) => <button type="button" key={type.id} className={selectedType === type.id ? 'is-active' : ''} onClick={() => setSelectedType(type.id)}>{type.label}</button>)}</div>
            <label className="workspace-search"><MagnifyingGlass size={18} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索题干或选项" /></label>
          </div>
          <div className="workspace-question-list">
            {filteredQuestions.slice(0, visibleCount).map((question, index) => <QuestionPreview key={`${question.sourceBatchId}-${question.sourceQuestionId}-${activeView}-${index}`} question={question} showFavorite={activeView === 'library'} onFavorite={setPendingFavorite} />)}
            {!filteredQuestions.length ? <div className="workspace-empty">当前筛选条件下没有题目</div> : null}
            {visibleCount < filteredQuestions.length ? <button className="load-more-questions" type="button" onClick={() => setVisibleCount((count) => count + 12)}>继续显示更多题目</button> : null}
          </div>
        </section>
        <aside className="paper-summary-panel">
          <h2>{activePaperName}题号概览</h2>
          <p>每位主播、每套试卷单独保存，互不影响。</p>
          {Object.entries(SLOT_RULES).map(([type, rule]) => <section key={type}><strong>{rule.label}</strong><span>{rule.start}–{rule.end}</span><small>{sectionCounts[type]} / {rule.end - rule.start + 1}</small></section>)}
          <div className="paper-rule-note"><WarningCircle size={18} /><span>收藏时必须放入对应题型号段，已有题号将被新收藏题目替换。</span></div>
        </aside>
      </div>
      {pendingFavorite ? <SlotSelectionModal question={pendingFavorite} papers={{ '1': paperOneQuestions, '2': paperTwoQuestions }} onClose={() => setPendingFavorite(null)} onConfirm={saveFavorite} /> : null}
    </main>
  );
}
