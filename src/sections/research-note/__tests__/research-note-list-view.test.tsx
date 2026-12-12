import type { ResearchNote } from 'src/api/research-note';

import { useLocation } from 'react-router';
import { act, screen, within, waitFor } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';
import { listNotes, getUserTags } from 'src/api/research-note';

import { noteCreatedRange, ResearchNoteListView } from '../view/research-note-list-view';

const push = vi.hoisted(() => vi.fn());

vi.mock('src/routes/hooks', () => ({ useRouter: () => ({ push }) }));

vi.mock('src/api/research-note', () => ({
  listNotes: vi.fn(),
  getUserTags: vi.fn(),
}));

vi.mock('src/components/scrollbar', () => ({
  Scrollbar: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const note: ResearchNote = {
  id: 7,
  tsCode: '000001.SZ',
  title: '银行事件复盘',
  content: '# 市场观察\n[政策链接](https://example.com) **影响有限**',
  tags: ['银行', '事件', '政策', '复盘'],
  isPinned: true,
  createdAt: '2026-08-10T08:00:00.000Z',
  updatedAt: '2026-08-12T08:00:00.000Z',
};

function emptyResult() {
  return { notes: [], total: 0, page: 1, pageSize: 12 };
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  vi.mocked(getUserTags).mockResolvedValue({ tags: ['银行', '事件'] });
  vi.mocked(listNotes).mockResolvedValue(emptyResult());
});

function CurrentSearch() {
  return <output data-testid="current-url">{useLocation().search}</output>;
}

describe('ResearchNoteListView', () => {
  it.each(['', '-1', '0.5', 'NaN', '99999999999999999999'])(
    '无效页码 %s 和非法选项只请求一次默认条件',
    async (raw) => {
      renderWithProviders(
        <>
          <ResearchNoteListView />
          <CurrentSearch />
        </>,
        { initialEntries: [`/research/notes?page=${raw}&sortBy=invalid&dateRange=bad`] }
      );
      await screen.findByText('还没有研究笔记');
      expect(listNotes).toHaveBeenCalledTimes(1);
      expect(listNotes).toHaveBeenCalledWith(
        expect.objectContaining({ page: 1, sortBy: 'updatedAt' })
      );
      expect(screen.getByTestId('current-url')).toHaveTextContent(/^$/);
    }
  );

  it.each([0, 1, 13])('过期的笔记链接自动校正末页，总数 %s 时不循环', async (total) => {
    const lastPage = Math.max(1, Math.ceil(total / 12));
    vi.mocked(listNotes)
      .mockResolvedValueOnce({ ...emptyResult(), total, page: 3 })
      .mockResolvedValueOnce({
        ...emptyResult(),
        total,
        page: lastPage,
        notes: total ? [note] : [],
      });
    renderWithProviders(
      <>
        <ResearchNoteListView />
        <CurrentSearch />
      </>,
      { initialEntries: ['/research/notes?keyword=alpha&sortBy=createdAt&page=3'] }
    );
    expect(
      await screen.findByText(total ? note.title : '没有符合当前条件的笔记')
    ).toBeInTheDocument();
    expect(listNotes).toHaveBeenCalledTimes(2);
    expect(listNotes).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: lastPage, sortBy: 'createdAt', keyword: 'alpha' })
    );
    const url = new URLSearchParams(screen.getByTestId('current-url').textContent ?? '');
    expect(url.get('page')).toBe(lastPage === 1 ? null : String(lastPage));
    expect(url.get('keyword')).toBe('alpha');
  });

  it.each([
    ['today', '20260101'],
    ['7d', '20251226'],
    ['30d', '20251203'],
    ['month', '20260101'],
  ] as const)('按 UTC 计算跨年的创建日期区间 %s', (key, since) => {
    expect(noteCreatedRange(key, new Date('2026-01-01T18:00:00.000Z'))).toEqual({
      since,
      until: '20260101',
    });
  });

  it('输入防抖和回车只发一次，旧结果及错误不会覆盖新搜索', async () => {
    let rejectOld!: (error: Error) => void;
    vi.mocked(listNotes)
      .mockResolvedValueOnce(emptyResult())
      .mockReturnValueOnce(
        new Promise((_, reject) => {
          rejectOld = reject;
        })
      )
      .mockResolvedValueOnce({ notes: [note], total: 1, page: 1, pageSize: 12 });
    const { user } = renderWithProviders(<ResearchNoteListView />);
    await screen.findByText('还没有研究笔记');
    const search = screen.getByPlaceholderText(/搜索标题/);
    await user.type(search, 'a{Enter}');
    await user.type(search, 'bc{Enter}{Enter}');
    expect(await screen.findByText(note.title)).toBeInTheDocument();
    await act(async () => rejectOld(new Error('旧错误')));
    expect(screen.queryByText('旧错误')).not.toBeInTheDocument();
    expect(screen.getByText(note.title)).toBeInTheDocument();
    expect(listNotes).toHaveBeenCalledTimes(3);
    expect(listNotes).toHaveBeenLastCalledWith(expect.objectContaining({ keyword: 'abc' }));
  });

  it('从 URL 恢复完整筛选 Body，并渲染卡片内容与分页', async () => {
    vi.mocked(listNotes).mockResolvedValue({ notes: [note], total: 25, page: 2, pageSize: 12 });

    renderWithProviders(<ResearchNoteListView />, {
      initialEntries: [
        '/research/notes?keyword=alpha&tags=银行,AI&sortBy=createdAt&dateRange=7d&pinned=1&hasStock=1&page=2',
      ],
    });

    await waitFor(() =>
      expect(listNotes).toHaveBeenCalledWith({
        page: 2,
        pageSize: 12,
        tags: ['银行', 'AI'],
        tsCode: undefined,
        keyword: 'alpha',
        sortBy: 'createdAt',
        sortOrder: 'desc',
        ...noteCreatedRange('7d'),
        pinnedOnly: true,
        hasStock: true,
      })
    );

    expect(await screen.findByText('银行事件复盘')).toBeInTheDocument();
    expect(screen.getByText(/市场观察.*政策链接.*影响有限/)).toBeInTheDocument();
    expect(screen.getByText('+1')).toBeInTheDocument();
    expect(screen.getByRole('navigation')).toBeInTheDocument();
  });

  it('区分 loading、empty 与 error，并可从错误直接重试', async () => {
    let resolveRequest!: (value: ReturnType<typeof emptyResult>) => void;
    vi.mocked(listNotes).mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRequest = resolve;
      })
    );

    const first = renderWithProviders(<ResearchNoteListView />);

    expect(document.querySelectorAll('.MuiSkeleton-root')).toHaveLength(6);
    expect(screen.queryByText('还没有研究笔记')).not.toBeInTheDocument();

    await act(async () => resolveRequest(emptyResult()));
    expect(await screen.findByText('还没有研究笔记')).toBeInTheDocument();
    first.unmount();

    vi.mocked(listNotes).mockReset();
    vi.mocked(listNotes)
      .mockRejectedValueOnce(new Error('笔记服务暂不可用'))
      .mockResolvedValueOnce(emptyResult());
    const { user } = renderWithProviders(<ResearchNoteListView />);

    expect(await screen.findByRole('alert')).toHaveTextContent('笔记服务暂不可用');
    await user.click(screen.getByRole('button', { name: '重试' }));

    await waitFor(() => expect(listNotes).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('还没有研究笔记')).toBeInTheDocument();
    expect(screen.queryByText('笔记服务暂不可用')).not.toBeInTheDocument();
  });

  it('分页与快捷筛选重置到正确页码并重新请求', async () => {
    vi.mocked(listNotes).mockResolvedValue({ notes: [note], total: 25, page: 1, pageSize: 12 });
    const { user } = renderWithProviders(<ResearchNoteListView />);

    expect(await screen.findByText('银行事件复盘')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Go to page 2' }));
    await waitFor(() =>
      expect(listNotes).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }))
    );

    await user.click(screen.getByText('今天'));
    await waitFor(() =>
      expect(listNotes).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 1, ...noteCreatedRange('today') })
      )
    );
  });

  it('记忆表格视图，并支持鼠标和键盘语义打开笔记', async () => {
    window.localStorage.setItem('research-note-view-mode', 'table');
    vi.mocked(listNotes).mockResolvedValue({ notes: [note], total: 1, page: 1, pageSize: 12 });
    const { user } = renderWithProviders(<ResearchNoteListView />);

    const row = await screen.findByRole('link', { name: '打开研究笔记 银行事件复盘' });
    expect(within(row).getByText('000001.SZ')).toBeInTheDocument();
    row.focus();
    await user.keyboard('{Enter}');
    expect(push).toHaveBeenLastCalledWith('/research/notes/7');
    await user.click(row);
    expect(push).toHaveBeenLastCalledWith('/research/notes/7');

    await user.click(screen.getByRole('button', { name: '卡片视图' }));
    expect(window.localStorage.getItem('research-note-view-mode')).toBe('card');
    expect(await screen.findByRole('link', { name: /银行事件复盘/ })).toHaveAttribute(
      'href',
      '/research/notes/7'
    );
  });

  it('新建菜单区分空白与模板路由', async () => {
    const { user } = renderWithProviders(<ResearchNoteListView />);
    await screen.findByText('还没有研究笔记');

    await user.click(screen.getByRole('button', { name: /新建笔记/ }));
    await user.click(screen.getByRole('menuitem', { name: /事件研究/ }));
    expect(push).toHaveBeenLastCalledWith('/research/notes/new?template=event');

    await user.click(screen.getByRole('button', { name: /新建笔记/ }));
    await user.click(screen.getByRole('menuitem', { name: /空白笔记/ }));
    expect(push).toHaveBeenLastCalledWith('/research/notes/new');
  });

  it('列表筛选保留含英文逗号的单标签', async () => {
    vi.mocked(getUserTags).mockResolvedValue({
      tags: ['宏观,政策'],
    });
    const { user } = renderWithProviders(<ResearchNoteListView />);
    await screen.findByText('还没有研究笔记');

    await user.click(screen.getByPlaceholderText('标签筛选'));
    await user.click(await screen.findByRole('option', { name: '宏观,政策' }));
    await waitFor(() =>
      expect(listNotes).toHaveBeenLastCalledWith(expect.objectContaining({ tags: ['宏观,政策'] }))
    );
  });
});
