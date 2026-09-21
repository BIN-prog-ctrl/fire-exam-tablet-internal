import questionBank from './questions.json';
import yangyangQuestionBank from './yangyang-questions.json';
import sujikeQuestionBank from './sujike-2026-08-26-questions.json';
import jingjingQuestionBank from './jingjing-2026-08-31-questions.json';
import anxinQuestionBank from './anxin-2026-08-31-questions.json';
import mengtiQuestionBank from './mengti-2026-09-01-questions.json';
import koujueQuestionBank from './koujue-answer-2026-09-02-questions.json';
import question139To225Bank from './question-139-225-2026-09-10-questions.json';
import monitorMaintenanceQuestionBank from './monitor-maintenance-2026-09-12-questions.json';
import sujikeAnalysisQuestionBank from './sujike-analysis-2026-09-18-questions.json';

export const QUESTION_BATCHES = [
  {
    id: 'system-built-in',
    name: '\u7cfb\u7edf\u5185\u7f6e\u9898\u5e93',
    importedAt: '2026-08-28',
    description: '\u5185\u90e8\u5e73\u677f\u7248\u9996\u6279\u5185\u7f6e\u8bd5\u9898',
    questions: questionBank,
  },
  {
    id: 'yangyang-2026-08-29',
    name: '\u6768\u6d0b\u9898\u5e93 \u00b7 2026-08-29',
    importedAt: '2026-08-29',
    description: '\u5355\u9009100\u9898\u3001\u591a\u900940\u9898\u3001\u5224\u65ad60\u9898',
    questions: yangyangQuestionBank,
  },
  {
    id: 'sujike-2026-08-26',
    name: '\u4e2d\u7ea7\u6d88\u9632\u901f\u8bb0\u8bfe\u5802 \u00b7 2026-08-26',
    importedAt: '2026-08-26',
    description: '\u5355\u900961\u9898\u3001\u591a\u900927\u9898\u3001\u5224\u65ad19\u9898',
    questions: sujikeQuestionBank,
  },
  {
    id: 'jingjing-2026-08-31',
    name: '\u626c\u5b66\u6d88\u64cd\u9759\u9759\u8001\u5e08 \u00b7 2026-08-31',
    importedAt: '2026-08-31',
    description: '\u5355\u900979\u9898\u3001\u591a\u90097\u9898',
    questions: jingjingQuestionBank,
  },
  {
    id: 'anxin-2026-08-31',
    name: '\u4e2d\u7ea7\u6d88\u9632\u5b89\u5fc3\u8001\u5e08 \u00b7 2026-08-31',
    importedAt: '2026-08-31',
    description: '\u5355\u900913\u9898\u3001\u591a\u900911\u9898\u3001\u5224\u65ad1\u9898',
    questions: anxinQuestionBank,
  },
  {
    id: 'mengti-topic-2026-09-01',
    name: '\u8499\u9898\u6280\u5de7\u4e13\u9898 \u00b7 2026-09-01',
    importedAt: '2026-09-01',
    description: '\u5355\u900912\u9898\u3001\u5224\u65ad2\u9898',
    questions: mengtiQuestionBank,
  },
  {
    id: 'koujue-answer-2026-09-02',
    name: '\u53e3\u8bc0\u7b54\u6848\u4e13\u9898 \u00b7 2026-09-02',
    importedAt: '2026-09-02',
    description: '\u5355\u900934\u9898\u3001\u591a\u900915\u9898',
    questions: koujueQuestionBank,
  },
  {
    id: 'question-139-225-2026-09-10',
    name: '139—225\u9898\u5e93 \u00b7 2026-09-10',
    importedAt: '2026-09-10',
    description: '\u5355\u900957\u9898\u3001\u591a\u900922\u9898\u3001\u5224\u65ad7\u9898\uff08\u539f\u7a3f\u7f3a\u7b2c191\u9898\uff09',
    questions: question139To225Bank,
  },
  {
    id: 'monitor-maintenance-2026-09-12',
    name: '\u4e2d\u7ea7\u6d88\u9632\uff08\u76d1\u63a7\u3001\u7ef4\u4fdd\uff09 \u00b7 2026-09-12',
    importedAt: '2026-09-12',
    description: '\u5355\u900955\u9898\u3001\u591a\u90096\u9898\u3001\u5224\u65ad51\u9898',
    questions: monitorMaintenanceQuestionBank,
  },
  {
    id: 'sujike-analysis-2026-09-18',
    name: '\u4e2d\u7ea7\u6d88\u9632\u901f\u8bb0\u8bfe\u5802\u89e3\u6790 \u00b7 2026-09-18',
    importedAt: '2026-09-18',
    description: '\u5355\u900931\u9898\u3001\u591a\u900923\u9898',
    questions: sujikeAnalysisQuestionBank,
  },
];

export function withQuestionSource(question, batch) {
  return {
    ...question,
    sourceQuestionId: question.sourceQuestionId || question.id,
    sourceBatchId: question.sourceBatchId || batch.id,
    sourceBatchName: question.sourceBatchName || batch.name,
  };
}

export function createDefaultPaper(questions, batchId) {
  const batch = QUESTION_BATCHES.find((item) => item.id === batchId) || QUESTION_BATCHES[0];
  return questions.map((question, index) => ({
    ...withQuestionSource(question, batch),
    id: index + 1,
  }));
}
