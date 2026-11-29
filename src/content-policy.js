export const primaryKnowledgeSource = 'feishu-knowledge';
export const primaryQuestionSource = 'feishu-interview';
export const isQuestionArticle = article => ['question','lesson','feishu-question'].includes(article.kind);
export const practiceTrack = article => article.source === primaryQuestionSource || article.track === 'ai' ? 'ai' : article.interviewRole === '运营' || /(?:五_增长|六_内容|七_活动)/.test(article.sourcePath || '') ? 'growth' : 'pm';
export const trackLabels = { ai:'AI 产品', pm:'传统产品', growth:'产品运营／增长' };
export function feishuQuestionMetadata(source, section) {
  const number = section.title.trim().match(/^(\d+)[、.]/);
  return source === primaryQuestionSource && section.blocks[0]?.type === 'heading2' && number ? {kind:'feishu-question',questionNo:Number(number[1]),track:'ai'} : {};
}
