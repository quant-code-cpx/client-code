import type { CalendarEvent } from 'src/api/alert';

import { act, screen } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';

import { CalendarTableView } from '../calendar-table-view';

const event: CalendarEvent = {
  id: 'event-1',
  date: '20260808',
  tsCode: '000001.SZ',
  stockName: '平安银行',
  type: 'DISCLOSURE',
  title: '半年报披露',
  detail: null,
};

describe('事件日历表格可访问性', () => {
  it('按影响力双向排序都保留真实零分、同分原序并将缺失值置尾', async () => {
    const events = [null, 0, 50, 0, undefined].map((impactScore, index) => ({
      ...event,
      id: String(index),
      title: '事件' + index,
      impactScore,
    }));
    const { user } = renderWithProviders(
      <CalendarTableView events={events} onSelectEvent={vi.fn()} onBatchSubscribe={vi.fn()} />
    );
    const sort = screen.getByText('影响力');
    const titles = () => screen.getAllByText(/^事件[0-4]$/).map((row) => row.textContent);
    await user.click(sort);
    expect(titles()).toEqual(['事件1', '事件3', '事件2', '事件0', '事件4']);
    await user.click(sort);
    expect(titles()).toEqual(['事件2', '事件1', '事件3', '事件0', '事件4']);
  });

  it('行与选择控件都有可读名称，键盘可打开事件详情', async () => {
    const onSelectEvent = vi.fn();
    const { user } = renderWithProviders(
      <CalendarTableView
        events={[event]}
        onSelectEvent={onSelectEvent}
        onBatchSubscribe={vi.fn()}
      />
    );

    expect(screen.getByRole('checkbox', { name: '选择全部事件' })).toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: '选择事件 平安银行 半年报披露' })
    ).toBeInTheDocument();

    const row = screen.getByLabelText('查看事件 平安银行 半年报披露');
    act(() => row.focus());
    await user.keyboard('{Enter}');

    expect(onSelectEvent).toHaveBeenCalledWith(event);
  });
});
