import { apiClient } from '../client';
import { getStockNotes } from '../research-note';

vi.mock('../client', () => ({ apiClient: { post: vi.fn() } }));

describe('getStockNotes', () => {
  it('keeps the original request and the complete notes array when pagination is omitted', async () => {
    const notes = [{ id: 2, content: '笔记正文' }, { id: 1, content: '置顶内容' }];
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
