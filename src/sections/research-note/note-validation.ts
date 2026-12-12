import type { ResearchNoteDraftPayload } from 'src/utils/research-note-draft-storage';

export function validateNoteTags(tags: string[]) {
  if (tags.length > 10) return '最多添加 10 个标签';
  if (tags.some((tag) => Array.from(tag).length > 30)) return '每个标签最多 30 个字符';
  return '';
}

export function validateNote({ title, content, tags, tsCode }: ResearchNoteDraftPayload) {
  if (!title.trim()) return '请填写标题';
  if (Array.from(title.trim()).length > 100) return '标题最多 100 个字符';
  if (!content.trim()) return '请填写正文';
  if (Array.from(content).length > 10000) return '正文最多 10,000 个字符';
  if (tsCode != null && !/^\d{6}\.(SH|SZ|BJ)$/.test(tsCode)) return '请重新选择关联股票';
  return validateNoteTags(tags);
}
