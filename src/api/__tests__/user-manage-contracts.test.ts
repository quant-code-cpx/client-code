import { apiClient } from '../client';
import { userManageApi, profileChanges, AUDIT_ACTION_LABEL } from '../user-manage';

vi.mock('../client', () => ({ apiClient: { post: vi.fn() } }));

it('用户搜索解包 items 并保留缺失昵称', async () => {
  const items = [{ id: 3, account: 'sample', role: 'USER', nickname: null }];
  vi.mocked(apiClient.post).mockResolvedValueOnce({ items });
  await expect(userManageApi.search({ keyword: 'sam' })).resolves.toEqual(items);
  expect(apiClient.post).toHaveBeenCalledWith('/api/user/search', { keyword: 'sam' }, undefined);
});

it('清除联系方式须显式传 null，已有空值和未修改昵称不传', () => {
  expect(
    profileChanges(
      {
        id: 3,
        account: 'sample',
        role: 'USER',
        status: 'ACTIVE',
        nickname: '样本',
        email: 'user@example.com',
        wechat: null,
        backtestQuota: 3,
        watchlistLimit: 10,
      },
      { nickname: '样本', email: ' ', wechat: '' }
    )
  ).toEqual({ email: null });
});

it('审计动作只展示服务端支持的用户操作', () => {
  expect(Object.keys(AUDIT_ACTION_LABEL).sort()).toEqual([
    'USER_CREATE',
    'USER_DELETE',
    'USER_RESET_PASSWORD',
    'USER_RESTORE',
    'USER_UPDATE_INFO',
    'USER_UPDATE_ROLE',
    'USER_UPDATE_STATUS',
  ]);
});

it('重置密码仅提交用户 ID 与新密码', async () => {
  const body = { id: 3, newPassword: 'fixture-password' };
  vi.mocked(apiClient.post).mockResolvedValueOnce({ newPassword: body.newPassword });
  await userManageApi.resetPassword(body);
  expect(apiClient.post).toHaveBeenCalledWith('/api/user/reset-password', body);
});
