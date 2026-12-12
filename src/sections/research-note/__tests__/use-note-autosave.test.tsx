import { act, waitFor, renderHook } from '@testing-library/react';

import {
  listNewNoteDrafts,
  readResearchNoteDraft,
  writeResearchNoteDraft,
} from 'src/utils/research-note-draft-storage';

import { deferred } from 'src/test/deferred';

vi.mock('src/api/research-note', () => ({
  createNote: vi.fn(),
  updateNote: vi.fn(),
}));

import type { ResearchNote } from 'src/api/research-note';

import { createNote, updateNote } from 'src/api/research-note';

import { useNoteAutosave } from '../use-note-autosave';

import type { AutosavePayload } from '../use-note-autosave';

// ----------------------------------------------------------------------

const initial: AutosavePayload = {
  title: '',
  content: '',
  tsCode: null,
  tags: [],
  isPinned: false,
};

const draft: AutosavePayload = {
  title: '未同步笔记',
  content: '本地草稿内容',
  tsCode: '600000.SH',
  tags: ['研究'],
  isPinned: true,
};

const savedNote: ResearchNote = {
  id: 12,
  ...draft,
  createdAt: '2026-08-08T00:00:00.000Z',
  updatedAt: '2026-08-08T00:00:00.000Z',
};

const latestDraft: AutosavePayload = {
  ...draft,
  title: 'create 期间继续编辑',
  content: '只允许最后一版成为服务端终态',
  tags: ['研究', '异步'],
};

function renderAutosave(userId: number | null, onRestore = vi.fn()) {
  return renderHook(() =>
    useNoteAutosave({
      noteId: 12,
      userId,
      initial,
      onRestore,
      debounceMs: 60_000,
    })
  );
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

afterEach(() => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
});

describe('useNoteAutosave — 本地草稿', () => {
  it.each([
    [{ title: ' ' }, '请填写标题'],
    [{ title: '文'.repeat(101) }, '标题最多 100 个字符'],
    [{ content: '' }, '请填写正文'],
    [{ content: '文'.repeat(10001) }, '正文最多 10,000 个字符'],
    [{ tags: Array.from({ length: 11 }, (_, i) => String(i)) }, '最多添加 10 个标签'],
    [{ tags: ['a'.repeat(31)] }, '每个标签最多 30 个字符'],
  ] as const)('保存前校验字段并保留本地草稿 %#', async (patch, message) => {
    const { result } = renderAutosave(7);
    const payload = { ...draft, ...patch, tags: [...('tags' in patch ? patch.tags : draft.tags)] };
    await act(async () => {
      result.current.schedule(payload);
      await result.current.flush();
    });
    expect(result.current.status).toBe('invalid');
    expect(result.current.errorMsg).toBe(message);
    expect(updateNote).not.toHaveBeenCalled();
    expect(readResearchNoteDraft(7, 12)).toMatchObject(payload);
  });

  it('新建笔记各自暂存，创建 A 完成后 B 草稿仍可恢复', async () => {
    const pending = deferred<ResearchNote>();
    vi.mocked(createNote).mockReturnValueOnce(pending.promise);
    const options = { noteId: null, userId: 7, initial, debounceMs: 60000 };
    const a = renderHook(() => useNoteAutosave(options));
    const b = renderHook(() => useNoteAutosave(options));
    let saving!: Promise<void>;
    const incomplete = { ...initial, content: '保留 B' };
    await act(async () => {
      a.result.current.schedule({ ...initial, title: '只有标题' });
      await a.result.current.flush();
      a.result.current.schedule(draft);
      saving = a.result.current.flush();
      b.result.current.schedule(incomplete);
      await b.result.current.flush();
    });
    expect(listNewNoteDrafts(7)).toHaveLength(2);
    await act(async () => {
      pending.resolve(savedNote);
      await saving;
    });
    expect(listNewNoteDrafts(7)).toHaveLength(1);
    const c = renderHook(() => useNoteAutosave(options));
    expect(c.result.current.restorableDraft).toMatchObject(incomplete);
    expect(listNewNoteDrafts(8)).toHaveLength(0);
  });

  it('旧标签页保存完成不删其他标签页更新过的本地修订', async () => {
    writeResearchNoteDraft(7, 12, draft);
    const pending = deferred<ResearchNote>();
    vi.mocked(updateNote).mockReturnValueOnce(pending.promise);
    const { result } = renderAutosave(7);
    await act(async () => {
      result.current.restoreDraft();
      const save = result.current.flush();
      writeResearchNoteDraft(7, 12, latestDraft);
      pending.resolve(savedNote);
      await save;
    });
    expect(readResearchNoteDraft(7, 12)).toMatchObject(latestDraft);
  });

  it('本地存储失败会独立提示', async () => {
    const fail = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new Error('quota');
    });
    const { result } = renderAutosave(7);
    await act(async () => {
      result.current.schedule({ ...draft, content: '' });
      await result.current.flush();
    });
    expect(result.current.storageFailed).toBe(true);
    fail.mockRestore();
  });

  it('只向当前用户展示草稿，并在恢复时回传完整内容', async () => {
    writeResearchNoteDraft(7, 12, draft);
    const onRestore = vi.fn();
    const { result } = renderAutosave(7, onRestore);

    await waitFor(() => {
      expect(result.current.restorableDraft).toMatchObject(draft);
    });

    act(() => result.current.restoreDraft());

    expect(onRestore).toHaveBeenCalledWith(draft);
    expect(result.current.restorableDraft).toBeNull();
    expect(result.current.status).toBe('dirty');
  });

  it('不会读取另一位用户的草稿', async () => {
    writeResearchNoteDraft(7, 12, draft);
    const { result } = renderAutosave(8);

    await waitFor(() => {
      expect(result.current.restorableDraft).toBeNull();
    });
  });

  it('保存失败时按当前用户和笔记写入草稿', async () => {
    vi.mocked(updateNote).mockRejectedValueOnce(new Error('network unavailable'));
    const { result } = renderAutosave(7);

    act(() => result.current.schedule(draft));
    await act(async () => {
      await result.current.flush();
    });

    expect(readResearchNoteDraft(7, 12)).toMatchObject(draft);
    expect(result.current.status).toBe('error');
  });

  it('保存成功后清理当前用户的本地草稿', async () => {
    writeResearchNoteDraft(7, 12, draft);
    vi.mocked(updateNote).mockResolvedValueOnce(savedNote);
    const { result } = renderAutosave(7);

    act(() => result.current.schedule(draft));
    await act(async () => {
      await result.current.flush();
    });

    expect(readResearchNoteDraft(7, 12)).toBeNull();
    expect(result.current.status).toBe('saved');
  });

  it('允许用户显式丢弃草稿', async () => {
    writeResearchNoteDraft(7, 12, draft);
    const { result } = renderAutosave(7);

    await waitFor(() => {
      expect(result.current.restorableDraft).not.toBeNull();
    });

    act(() => result.current.discardDraft());

    expect(readResearchNoteDraft(7, 12)).toBeNull();
    expect(result.current.restorableDraft).toBeNull();
  });

  it('create 期间继续编辑时只创建一次，并串行把最后一版更新到新 id', async () => {
    const pendingCreate = deferred<ResearchNote>();
    vi.mocked(createNote).mockReturnValueOnce(pendingCreate.promise);
    vi.mocked(updateNote).mockResolvedValueOnce({ ...savedNote, ...latestDraft });
    const onCreated = vi.fn();
    const { result } = renderHook(() =>
      useNoteAutosave({
        noteId: null,
        userId: 7,
        initial,
        onCreated,
        debounceMs: 60_000,
      })
    );

    let flushPromise!: Promise<void>;
    act(() => {
      result.current.schedule(draft);
      flushPromise = result.current.flush();
    });
    await waitFor(() => expect(createNote).toHaveBeenCalledTimes(1));

    act(() => result.current.schedule(latestDraft));
    expect(updateNote).not.toHaveBeenCalled();

    await act(async () => {
      pendingCreate.resolve(savedNote);
      await flushPromise;
    });

    expect(createNote).toHaveBeenCalledTimes(1);
    expect(updateNote).toHaveBeenCalledWith({ id: 12, ...latestDraft });
    expect(onCreated).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('saved');
  });

  it('已有笔记的并发 flush 合并为单飞，并按 last-write-wins 串行保存', async () => {
    const firstUpdate = deferred<ResearchNote>();
    const secondUpdate = deferred<ResearchNote>();
    vi.mocked(updateNote)
      .mockReturnValueOnce(firstUpdate.promise)
      .mockReturnValueOnce(secondUpdate.promise);
    const { result } = renderAutosave(7);

    let firstFlush!: Promise<void>;
    let secondFlush!: Promise<void>;
    act(() => {
      result.current.schedule(draft);
      firstFlush = result.current.flush();
    });
    await waitFor(() => expect(updateNote).toHaveBeenCalledTimes(1));

    act(() => {
      result.current.schedule(latestDraft);
      secondFlush = result.current.flush();
    });
    expect(updateNote).toHaveBeenCalledTimes(1);

    await act(async () => {
      firstUpdate.resolve(savedNote);
      await firstUpdate.promise;
    });
    await waitFor(() => expect(updateNote).toHaveBeenCalledTimes(2));

    await act(async () => {
      secondUpdate.resolve({ ...savedNote, ...latestDraft });
      await Promise.all([firstFlush, secondFlush]);
    });

    expect(vi.mocked(updateNote).mock.calls[1]?.[0]).toEqual({ id: 12, ...latestDraft });
    expect(result.current.status).toBe('saved');
  });

  it('页面隐藏时仅落本地，恢复可见后立即续传最新草稿', async () => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    vi.mocked(updateNote).mockResolvedValueOnce(savedNote);
    const { result } = renderAutosave(7);

    act(() => result.current.schedule(draft));

    expect(updateNote).not.toHaveBeenCalled();
    expect(readResearchNoteDraft(7, 12)).toMatchObject(draft);

    await act(async () => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
      document.dispatchEvent(new Event('visibilitychange'));
    });

    await waitFor(() => expect(updateNote).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(result.current.status).toBe('saved'));
  });

  it('请求期间转入后台时不串起下一次保存，恢复可见后再续传最新版本', async () => {
    const firstUpdate = deferred<ResearchNote>();
    vi.mocked(updateNote)
      .mockReturnValueOnce(firstUpdate.promise)
      .mockResolvedValueOnce({ ...savedNote, ...latestDraft });
    const { result } = renderAutosave(7);

    let flushPromise!: Promise<void>;
    act(() => {
      result.current.schedule(draft);
      flushPromise = result.current.flush();
    });
    await waitFor(() => expect(updateNote).toHaveBeenCalledTimes(1));

    act(() => {
      result.current.schedule(latestDraft);
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await act(async () => {
      firstUpdate.resolve(savedNote);
      await flushPromise;
    });

    expect(updateNote).toHaveBeenCalledTimes(1);
    expect(readResearchNoteDraft(7, 12)).toMatchObject(latestDraft);

    await act(async () => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitFor(() => expect(updateNote).toHaveBeenCalledTimes(2));
    expect(vi.mocked(updateNote).mock.calls[1]?.[0]).toEqual({ id: 12, ...latestDraft });
    await waitFor(() => expect(result.current.status).toBe('saved'));
  });

  it('卸载时先持久化未保存内容，并在请求完成后清理草稿且不更新已卸载组件', async () => {
    const pendingUpdate = deferred<ResearchNote>();
    vi.mocked(updateNote).mockReturnValueOnce(pendingUpdate.promise);
    const { result, unmount } = renderAutosave(7);

    act(() => result.current.schedule(draft));
    unmount();

    expect(readResearchNoteDraft(7, 12)).toMatchObject(draft);
    await waitFor(() => expect(updateNote).toHaveBeenCalledWith({ id: 12, ...draft }));

    pendingUpdate.resolve(savedNote);
    await pendingUpdate.promise;
    await waitFor(() => expect(readResearchNoteDraft(7, 12)).toBeNull());
  });
});
