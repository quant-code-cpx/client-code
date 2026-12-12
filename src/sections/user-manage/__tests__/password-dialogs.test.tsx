import type { UserManageItem } from 'src/api/user-manage';

import { act, screen, fireEvent } from '@testing-library/react';

import { deferred } from 'src/test/deferred';
import { render, renderWithProviders } from 'src/test/test-utils';

import { UserRoleDialog } from '../user-role-dialog';
import { UserManageFormDialog } from '../user-manage-form-dialog';
import { UserManageResetPasswordDialog } from '../user-manage-reset-password-dialog';

vi.mock('src/permission', () => ({ usePermission: () => ({ canManage: () => true }) }));

const account: UserManageItem = {
  id: 2,
  account: 'example_user',
  nickname: '演示',
  status: 'ACTIVE',
  role: 'USER',
  email: null,
  wechat: null,
  backtestQuota: 10,
  watchlistLimit: 10,
};
const onClose = vi.fn();
const onCreate = vi.fn();
const onUpdate = vi.fn();
const view = (open = true) => (
  <UserManageFormDialog
    mode="create"
    open={open}
    onClose={onClose}
    onCreate={onCreate}
    onUpdate={onUpdate}
  />
);

function enterCreate() {
  fireEvent.change(screen.getByRole('textbox', { name: /账号/ }), {
    target: { value: account.account },
  });
  fireEvent.change(screen.getByRole('textbox', { name: /昵称/ }), {
    target: { value: account.nickname },
  });
  fireEvent.click(screen.getByText('随机生成强密码'));
  const password = screen.getByLabelText(/^初始密码/);
  expect(password).toHaveAttribute('type', 'text');
  return (password as HTMLInputElement).value;
}

beforeEach(() => {
  vi.clearAllMocks();
  onCreate.mockImplementation(async ({ password }: { password: string }) => password);
});

afterEach(() => {
  vi.useRealTimers();
});

it.each(['手动', '倒计时'])(
  '创建成功后%s清除密码，不恢复输入框，关闭重开不保留密码或显示状态',
  async (action) => {
    const dialog = render(view());
    const password = enterCreate();
    vi.useFakeTimers();
    await act(async () => {
      fireEvent.click(screen.getByText('创建'));
    });
    expect(screen.getByText(password)).toBeInTheDocument();
    if (action === '手动') {
      fireEvent.click(screen.getByRole('button', { name: '立即清除' }));
    } else {
      act(() => vi.advanceTimersByTime(29000));
      expect(screen.getByText(password)).toBeInTheDocument();
      act(() => vi.advanceTimersByTime(1000));
    }
    expect(screen.getByText(/初始密码已清除/)).toBeInTheDocument();
    expect(screen.queryByText(password)).toBeNull();
    expect(screen.queryByDisplayValue(password)).toBeNull();
    expect(screen.queryByText('创建')).toBeNull();
    dialog.rerender(view(false));
    dialog.rerender(view());
    for (const field of [screen.getByLabelText(/^初始密码/), screen.getByLabelText(/^确认密码/)]) {
      expect(field).toHaveAttribute('type', 'password');
      expect(field).toHaveValue('');
    }
  }
);

it('写入期间禁止取消、Esc 和遮罩，失败后保留输入并恢复关闭', async () => {
  const pending = deferred<string>();
  onCreate.mockReturnValueOnce(pending.promise);
  render(view());
  const password = enterCreate();
  fireEvent.click(screen.getByText('创建'));
  expect(screen.getByText('取消')).toBeDisabled();
  const paper = screen.getByRole('dialog');
  fireEvent.keyDown(paper, { key: 'Escape' });
  const backdrop = paper.parentElement!;
  fireEvent.mouseDown(backdrop);
  fireEvent.click(backdrop);
  expect(onClose).not.toHaveBeenCalled();
  await act(async () => pending.reject(new Error('创建失败')));
  expect(screen.getByText('创建失败')).toBeInTheDocument();
  expect(screen.getByLabelText(/^初始密码/)).toHaveValue(password);
  fireEvent.keyDown(paper, { key: 'Escape' });
  expect(onClose).toHaveBeenCalledOnce();
});

it('外部关闭后重开，旧请求的成功密码不会写入新会话', async () => {
  const pending = deferred<string>();
  onCreate.mockReturnValueOnce(pending.promise);
  const dialog = render(view());
  const password = enterCreate();
  fireEvent.click(screen.getByText('创建'));
  dialog.rerender(view(false));
  dialog.rerender(view());
  await act(async () => pending.resolve(password));
  expect(screen.queryByText(password)).toBeNull();
  expect(screen.getByLabelText(/^初始密码/)).toHaveValue('');
});

it('重置密码后复制失败可见，清除后不可再次查看，切换账号清空表单', async () => {
  const onReset = vi.fn().mockResolvedValue('placeholder123');
  const reset = (id: number) => (
    <UserManageResetPasswordDialog
      open
      account={'demo' + id}
      userId={id}
      onReset={onReset}
      onClose={onClose}
    />
  );
  const dialog = render(reset(1));
  fireEvent.click(screen.getByText('随机生成强密码'));
  fireEvent.click(screen.getByText('确认重置'));
  await screen.findByText('placeholder123');
  const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  try {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error('拒绝授权')) },
    });
    fireEvent.click(screen.getByRole('button', { name: '复制新密码' }));
    expect(await screen.findByText(/复制失败/)).toBeInTheDocument();
  } finally {
    if (original) Object.defineProperty(navigator, 'clipboard', original);
    else Reflect.deleteProperty(navigator, 'clipboard');
  }
  fireEvent.click(screen.getByText('立即清除'));
  expect(screen.getByText(/新密码已清除/)).toBeInTheDocument();
  expect(screen.queryByText('placeholder123')).toBeNull();
  expect(screen.queryByText('确认重置')).toBeNull();
  dialog.rerender(reset(2));
  expect(screen.getByLabelText(/^新密码/)).toHaveValue('');
  expect(screen.getByLabelText(/^新密码/)).toHaveAttribute('type', 'password');
});

it('创建用户与调整角色的下拉框都可按名称定位并通过键盘选择', async () => {
  const create = renderWithProviders(view());
  const field = screen.getByRole('combobox', { name: '角色' });
  act(() => field.focus());
  await create.user.keyboard('{ArrowDown}{Home}{Enter}');
  expect(field).toHaveTextContent('管理员');
  create.unmount();
  renderWithProviders(<UserRoleDialog open row={account} onClose={onClose} onSubmit={vi.fn()} />);
  expect(screen.getByRole('combobox', { name: '目标角色' })).toBeInTheDocument();
});
