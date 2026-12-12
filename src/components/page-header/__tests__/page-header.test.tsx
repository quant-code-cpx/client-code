import { screen } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';

import { PageHeader } from '../page-header';

it('视觉字号和标题层级独立，嵌入面板保留唯一页面主标题', () => {
  renderWithProviders(
    <>
      <PageHeader title="页面" description="说明" action={<button type="button">新建</button>} />
      <PageHeader title="子面板" component="h2" variant="h5" />
    </>
  );
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  expect(screen.getByRole('heading', { name: '页面', level: 1 })).toHaveClass('MuiTypography-h4');
  expect(screen.getByRole('heading', { name: '子面板', level: 2 })).toHaveClass('MuiTypography-h5');
  expect(screen.getByText('说明')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '新建' })).toBeInTheDocument();
});
