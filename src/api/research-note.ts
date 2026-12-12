import { apiClient } from './client';

// ----------------------------------------------------------------------

export type ResearchNote = {
  id: number;
  tsCode: string | null;
  title: string;
  content: string;
  tags: string[];
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
  /** v2 字段；后端就绪前可能为 undefined */
  deletedAt?: string | null;
  wordCount?: number;
  versionCount?: number;
};

export type ResearchNoteListResult = {
  notes: ResearchNote[];
  total: number;
  page: number;
  pageSize: number;
};

export type ResearchNoteQuery = {
  tsCode?: string;
  tags?: string[];
  keyword?: string;
  page?: number;
  pageSize?: number;
  sortBy?: 'createdAt' | 'updatedAt';
  sortOrder?: 'asc' | 'desc';
  /** v2 扩展，等后端就绪后启用 */
  dateRange?: 'today' | '7d' | '30d' | 'month';
  pinnedOnly?: boolean;
  hasStock?: boolean;
};

export function listNotes(query: ResearchNoteQuery) {
  return apiClient.post<ResearchNoteListResult>('/api/research-note/list', query);
}

export function getNoteById(id: number) {
  return apiClient.post<ResearchNote>('/api/research-note/detail', { id });
}

export function createNote(data: {
  tsCode?: string;
  title: string;
  content: string;
  tags?: string[];
  isPinned?: boolean;
}) {
  return apiClient.post<ResearchNote>('/api/research-note/create', data);
}

export function updateNote(data: {
  id: number;
  tsCode?: string | null;
  title?: string;
  content?: string;
  tags?: string[];
  isPinned?: boolean;
}) {
  return apiClient.post<ResearchNote>('/api/research-note/update', data);
}

export function deleteNote(id: number) {
  return apiClient.post<{ message: string }>('/api/research-note/delete', { id });
}

export function getUserTags() {
  return apiClient.post<{ tags: string[] }>('/api/research-note/tags');
}

/** BE returns { notes, total }; adapter unwraps to flat array */
export async function getStockNotes(
  tsCode: string,
  pagination?: Pick<ResearchNoteQuery, 'page' | 'pageSize'>
): Promise<ResearchNote[]> {
  const res = await apiClient.post<{ notes: ResearchNote[]; total: number }>(
    '/api/research-note/stock',
    { ...pagination, tsCode }
  );
  return res?.notes ?? [];
}
