export type ResearchNoteDraftPayload = {
  title: string;
  content: string;
  tsCode: string | null;
  tags: string[];
  isPinned: boolean;
};

export type StoredResearchNoteDraft = ResearchNoteDraftPayload & {
  savedAt: string;
};

export type DraftScope = number | 'new' | `new:${string}`;

export type DraftEntry = { scope: DraftScope; draft: StoredResearchNoteDraft };

export function createDraftScope(): DraftScope {
  return `new:${crypto.getRandomValues(new Uint32Array(4)).join('-')}`;
}

const DRAFT_PREFIX = 'research-note-draft:v2:';
const LEGACY_DRAFT_PREFIX = 'research-note-draft-';

function draftKey(userId: number, scope: DraftScope): string {
  return `${DRAFT_PREFIX}${userId}:${scope}`;
}

function isStoredDraft(value: unknown): value is StoredResearchNoteDraft {
  if (value === null || typeof value !== 'object') return false;
  const draft = value as Partial<StoredResearchNoteDraft>;
  return (
    typeof draft.title === 'string' &&
    typeof draft.content === 'string' &&
    (typeof draft.tsCode === 'string' || draft.tsCode === null) &&
    Array.isArray(draft.tags) &&
    draft.tags.every((tag) => typeof tag === 'string') &&
    typeof draft.isPinned === 'boolean' &&
    typeof draft.savedAt === 'string'
  );
}

export function readResearchNoteDraft(
  userId: number,
  scope: DraftScope
): StoredResearchNoteDraft | null {
  const key = draftKey(userId, scope);
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const draft: unknown = JSON.parse(raw);
    if (isStoredDraft(draft)) return draft;
    localStorage.removeItem(key);
  } catch {
    // 无法解析或访问存储时按无草稿处理。
  }
  return null;
}

/** 每个新建编辑器独立暂存，同时接纳旧版本共用的 new 草稿。 */
export function listNewNoteDrafts(userId: number): DraftEntry[] {
  const prefix = draftKey(userId, 'new');
  const entries: DraftEntry[] = [];
  try {
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const key = localStorage.key(i);
      if (!key || (key !== prefix && !key.startsWith(`${prefix}:`))) continue;
      const scope: DraftScope = key === prefix ? 'new' : `new:${key.slice(prefix.length + 1)}`;
      const draft = readResearchNoteDraft(userId, scope);
      if (draft) entries.push({ scope, draft });
    }
  } catch {
    // 禁用浏览器存储时仍可在线编辑。
  }
  return entries.sort((a, b) => b.draft.savedAt.localeCompare(a.draft.savedAt));
}

export function writeResearchNoteDraft(
  userId: number,
  scope: DraftScope,
  payload: ResearchNoteDraftPayload
): StoredResearchNoteDraft | null {
  const entry = { ...payload, savedAt: new Date().toISOString() };
  try {
    localStorage.setItem(draftKey(userId, scope), JSON.stringify(entry));
    return entry;
  } catch {
    return null;
  }
}

export function removeResearchNoteDraft(
  userId: number,
  scope: DraftScope,
  expected: StoredResearchNoteDraft
): void {
  try {
    // 另一标签页在请求期间更新同一笔记时，保留它的新版本。
    if (JSON.stringify(readResearchNoteDraft(userId, scope)) !== JSON.stringify(expected)) return;
    localStorage.removeItem(draftKey(userId, scope));
  } catch {
    // 无存储权限时忽略。
  }
}

/** 登出时移除当前浏览器中的笔记草稿，避免下一位登录者恢复前一位用户的内容。 */
export function clearResearchNoteDrafts(): void {
  try {
    for (let index = localStorage.length - 1; index >= 0; index -= 1) {
      const key = localStorage.key(index);
      if (key?.startsWith(DRAFT_PREFIX) || key?.startsWith(LEGACY_DRAFT_PREFIX)) {
        localStorage.removeItem(key);
      }
    }
  } catch {
    // 无存储权限时忽略。
  }
}
