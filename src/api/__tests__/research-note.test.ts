import { apiClient } from '../client';
import { getUserTags, getStockNotes } from '../research-note';

vi.mock('../client', () => ({ apiClient: { post: vi.fn() } }));

it('将标签计数对象与旧版字符串统一适配且保留标签内的逗号', async () => {
  vi.mocked(apiClient.post).mockResolvedValueOnce({
    tags: [{ tag: '银行,保险', count: 2 }, '政策'],
  });
  await expect(getUserTags()).resolves.toEqual({ tags: ['银行,保险', '政策'] });
});

describe('getStockNotes', () => {
  it('keeps the original request and the complete notes array when pagination is omitted', async () => {
    const notes = [
      { id: 2, content: '笔记正文' },
      { id: 1, content: '置顶内容' },
    ];
    vi.mocked(apiClient.post).mockResolvedValueOnce({ notes, total: 2 });
    expect(await getStockNotes('600519.SH')).toEqual(notes);
    expect(apiClient.post).toHaveBeenLastCalledWith('/api/research-note/stock', {
      tsCode: '600519.SH',
    });
  });

  it('forwards optional pagination and keeps the array return type on empty pages', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ notes: [], total: 20 });
    expect(await getStockNotes('600519.SH', { page: 2, pageSize: 20 })).toEqual([]);
    expect(apiClient.post).toHaveBeenLastCalledWith('/api/research-note/stock', {
      tsCode: '600519.SH',
      page: 2,
      pageSize: 20,
    });
  });
});
