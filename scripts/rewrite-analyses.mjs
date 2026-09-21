import { readFile, writeFile } from 'node:fs/promises';

const dataUrl = new URL('../src/data/questions.json', import.meta.url);
const questions = JSON.parse(await readFile(dataUrl, 'utf8'));
const writeChanges = process.argv.includes('--write');

const dropMarkers = [
  '同学', '直播间', '点个关注', '记得关注', '领多选题', '群消息', '群视频', '好友',
  '转发', '上课', '老师', '分数', '加零点五分', '过题', '下一题', '下一道', '下一个题',
  '接着往下', '继续往下', '早上', '上午', '中午', '下午', '晚上', '开播', '爱你',
];

const promptMarkers = [
  '选哪个', '怎么选', '如何选', '该选', '一起来答', '来答', '想一想', '会不会', '有没有会',
  '大家', '咱们', '看看这道题', '看一下这道题', '这道题选什么', '哪个选项', '四个选项',
];

const factMarkers = [
  '属于', '分为', '包括', '组成', '应当', '应能', '不应', '不得', '不能', '可以', '适用',
  '安装', '设置', '开启', '关闭', '记录', '采用', '称为', '叫做', '指的是', '表示', '为', '是',
];

function compact(value) {
  return value.replace(/\s+/g, '').replace(/[…]+/g, '。').trim();
}

function normalizeSentence(sentence) {
  let value = compact(sentence)
    .replace(/[？！]+$/g, '。')
    .replace(/[，,；;：:]+$/g, '。')
    .replace(/^(好|来|那么|然后|首先|再来|嗯|呃|哎|啊)+[，,。]?/g, '')
    .replace(/(对不对|是不是|对吧|明白吗|学会了吗|知道吗|好吗|可以吗)(?=[，,。？！]|$)/g, '')
    .replace(/所以说/g, '因此')
    .replace(/也就是说/g, '即')
    .replace(/它的话/g, '其')
    .replace(/它呢/g, '其')
    .replace(/这个的话/g, '该项')
    .replace(/的话/g, '')
    .replace(/我们(就|要|需要|可以|来看|知道|记住)?/g, '')
    .replace(/本题哈/g, '本题')
    .replace(/这道题哈/g, '本题')
    .replace(/这道题/g, '本题')
    .replace(/题目问到/g, '题干涉及')
    .replace(/问到/g, '涉及')
    .replace(/找的是/g, '对应')
    .replace(/找/g, '对应')
    .replace(/呢/g, '')
    .replace(/[哈呀啊哦嘛]+(?=[，,。]|$)/g, '')
    .replace(/([，,。])\1+/g, '$1')
    .replace(/^[，,。]+|[，,]+$/g, '')
    .trim();

  if (value && !/[。！？]$/.test(value)) value += '。';
  return value;
}

function overlapScore(sentence, answerTexts) {
  const normalized = sentence.replace(/[^\u4e00-\u9fa5A-Za-z0-9]/g, '').toLowerCase();
  let score = 0;
  for (const answer of answerTexts) {
    const target = answer.replace(/[^\u4e00-\u9fa5A-Za-z0-9]/g, '').toLowerCase();
    if (target.length >= 2 && normalized.includes(target)) score += 4;
    for (let index = 0; index < target.length - 1; index += 1) {
      if (normalized.includes(target.slice(index, index + 2))) score += 0.4;
    }
  }
  return score;
}

function isDuplicate(candidate, accepted) {
  const core = candidate.replace(/[^\u4e00-\u9fa5A-Za-z0-9]/g, '');
  return accepted.some((item) => {
    const other = item.replace(/[^\u4e00-\u9fa5A-Za-z0-9]/g, '');
    return core === other || (core.length > 12 && (core.includes(other) || other.includes(core)));
  });
}

function extractFacts(question) {
  const answerTexts = question.answers.map((index) => question.options[index]);
  const segments = compact(question.analysis)
    .replace(/([。！？；])/g, '$1\n')
    .split(/\n+/)
    .map((sentence, index) => ({ index, original: sentence, value: normalizeSentence(sentence) }))
    .filter(({ original, value }) => {
      if (value.length < 9 || value.length > 125) return false;
      if (dropMarkers.some((marker) => original.includes(marker))) return false;
      if (promptMarkers.some((marker) => original.includes(marker))) return false;
      if (/答案|[A-Ea-e]选项|选择[一二三四五0-9A-Ea-e]|直接过|答对|答错/.test(original)) return false;
      if (!factMarkers.some((marker) => value.includes(marker))) return false;
      return true;
    })
    .map((item) => ({
      ...item,
      score: overlapScore(item.value, answerTexts)
        + factMarkers.reduce((total, marker) => total + (item.value.includes(marker) ? 0.35 : 0), 0),
    }))
    .sort((a, b) => b.score - a.score || a.index - b.index);

  const selected = [];
  let totalLength = 0;
  for (const segment of segments) {
    if (selected.length >= 4 || totalLength + segment.value.length > 240) continue;
    if (isDuplicate(segment.value, selected.map((item) => item.value))) continue;
    selected.push(segment);
    totalLength += segment.value.length;
  }

  return selected.sort((a, b) => a.index - b.index).map((item) => item.value);
}

function fallbackReason(question, answerTexts) {
  const negative = /不属于|不正确|错误|不宜|不能|不得|不应|不包括|除外/.test(question.stem);
  if (question.type === '判断题') {
    return `依据相关消防技术要求，题干所述内容判定为“${answerTexts.join('、')}”。`;
  }
  if (negative) {
    return `题干含有否定限定词，应选择不符合相关定义、组成或适用条件的项目，即“${answerTexts.join('、')}”。`;
  }
  return `依据相关定义、组成或技术要求，符合题意的内容为“${answerTexts.join('、')}”。`;
}

function statementReason(question, answerTexts) {
  const answerText = answerTexts.join('、');
  const stem = question.stem
    .replace(/[（(]\s*[）)]/g, '（）')
    .replace(/[。？！；\s]+$/g, '')
    .trim();
  const negative = /不属于|不正确|错误|不宜|不能|不得|不应|不包括|除外|不符合/.test(stem);
  const genericChoice = /^(下列|以下|关于)|哪一项|哪项|哪种|哪个/.test(stem);

  if (question.type === '判断题') {
    return answerText === '正确'
      ? '题干表述符合相关定义或技术要求，判定为正确。'
      : '题干表述不符合相关定义或技术要求，判定为错误。';
  }

  if (genericChoice) {
    return negative
      ? `题干含有否定限定词。“${answerText}”不符合相关定义、分类或技术要求，是题干要求选择的项目。`
      : `依据相关定义、分类或技术要求，符合题意的项目为“${answerText}”。`;
  }

  if (stem.includes('（）')) {
    const completed = stem.replace(/（）/g, answerText);
    return `依据相关定义或技术要求，${completed}。`;
  }

  return negative
    ? `依据相关定义或技术要求，题干所述限制条件对应“${answerText}”。`
    : `依据相关定义或技术要求，题干所述内容对应“${answerText}”。`;
}

function rewrite(question) {
  const letters = question.answers.map((index) => String.fromCharCode(65 + index));
  const answerTexts = question.answers.map((index) => question.options[index]);
  const reason = statementReason(question, answerTexts);
  return `${reason}因此，应选${letters.join('、')}。`
    .replace(/。。+/g, '。')
    .replace(/。因此/g, '。因此');
}

const rewritten = questions.map((question) => ({ ...question, analysis: rewrite(question) }));

if (writeChanges) {
  await writeFile(dataUrl, `${JSON.stringify(rewritten, null, 2)}\n`, 'utf8');
  console.log(`已书面化重写 ${rewritten.length} 道题解析。`);
} else {
  for (const question of rewritten.slice(0, 12)) {
    console.log(`\n#${question.id} ${question.stem}\n${question.analysis}`);
  }
}

const oralMarkers = ['同学', '关注', '直播', '老师', '下一题', '下一道', '过题', '想一想', '选哪个'];
console.log('\n口语化残留统计：');
for (const marker of oralMarkers) {
  console.log(`${marker}: ${rewritten.filter((question) => question.analysis.includes(marker)).length}`);
}
console.log(`平均解析长度：${Math.round(rewritten.reduce((sum, question) => sum + question.analysis.length, 0) / rewritten.length)} 字`);
