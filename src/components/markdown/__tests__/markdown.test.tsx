import { act, screen } from '@testing-library/react';

import { render, renderWithProviders } from 'src/test/test-utils';

import { Markdown } from '../markdown';
import { ResearchNotePreview } from '../../../sections/research-note/research-note-preview';

describe('Markdown', () => {
  it('多段正文嵌入页面不新增一级标题，保留标题相对层次', () => {
    renderWithProviders(
      <>
        <h1>页面</h1>
        <Markdown>{'# 研究结论\n\n## 风险\n\n### 说明'}</Markdown>
        <Markdown># 新增笔记</Markdown>
      </>
    );
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 2, name: '研究结论' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: '风险' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 4, name: '说明' })).toBeInTheDocument();
  });

  it('保留链接焦点，同时让正文和引用目标独立更新', () => {
    const content = '[来源](citation:one)';
    const { rerender } = render(
      <Markdown citationResolver={() => ({ href: '/first' })}>{content}</Markdown>
    );
    const link = screen.getByRole('link', { name: '来源' });
    act(() => link.focus());
    rerender(<Markdown citationResolver={() => ({ href: '/second' })}>{content}</Markdown>);
    expect(screen.getByRole('link', { name: '来源' })).toBe(link);
    expect(link).toHaveFocus();
    expect(link).toHaveAttribute('href', '/second');
    rerender(<Markdown>{'[更新来源](/next)\n\n已更新'}</Markdown>);
    expect(link).toHaveFocus();
    expect(link).toHaveTextContent('更新来源');
    expect(screen.getByText('已更新')).toBeInTheDocument();
  });

  it('渲染 GFM 标题、删除线、任务项和表格', () => {
    renderWithProviders(
      <Markdown>
        {
          '# 研究结论\n\n~~旧结论~~\n\n- [x] 已核验\n\n| 指标 | 值 |\n| --- | ---: |\n| ROE | 32.5% |'
        }
      </Markdown>
    );

    expect(screen.getByRole('heading', { name: '研究结论' })).toBeInTheDocument();
    expect(screen.getByText('旧结论').tagName).toBe('DEL');
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('checkbox')).toBeChecked();
  });

  it('丢弃 raw HTML、危险链接和图片节点', () => {
    renderWithProviders(
      <Markdown>
        {
          '<script>alert(1)</script><img src=x onerror=alert(1)>\n\n[执行](javascript:alert(1))\n\n![远程图](https://example.com/x.png)'
        }
      </Markdown>
    );

    expect(document.querySelector('script')).toBeNull();
    expect(document.querySelector('img')).toBeNull();
    expect(screen.getByText('执行').closest('a')).toBeNull();
    expect(screen.getByText('[图片已禁用：远程图]')).toBeInTheDocument();
  });

  it('安全外链使用新窗口隔离', () => {
    renderWithProviders(<Markdown>[官方公告](https://example.com/report)</Markdown>);

    const link = screen.getByRole('link', { name: '官方公告' });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('保留单美元金额文本', () => {
    const { container } = renderWithProviders(
      <Markdown>目标价从 $100 上调至 $120，预期收益 20%</Markdown>
    );

    expect(screen.getByText('目标价从 $100 上调至 $120，预期收益 20%')).toBeInTheDocument();
    expect(container.querySelector('.katex')).not.toBeInTheDocument();
  });

  it('渲染既有单美元行内公式和块公式', () => {
    const { container } = renderWithProviders(
      <Markdown>{'行内公式 $E=mc^2$\n\n$$\n\\sigma = \\sqrt{\\operatorname{Var}(R)}\n$$'}</Markdown>
    );

    expect(container.querySelectorAll('.katex')).toHaveLength(2);
    expect(container.querySelector('.katex-display .katex')).toBeInTheDocument();
    expect(container.querySelectorAll('.katex-mathml math')).toHaveLength(2);
  });

  it('不改写代码中的美元内容', () => {
    const { container } = renderWithProviders(
      <Markdown>{'`$100 上调至 $120`\n\n```text\n$200 上调至 $240\n```'}</Markdown>
    );

    expect(screen.getByText('$100 上调至 $120').tagName).toBe('CODE');
    expect(screen.getByText('$200 上调至 $240').tagName).toBe('CODE');
    expect(container.querySelector('.katex')).not.toBeInTheDocument();
  });

  it('流式阶段保持低成本纯文本，不创建 Markdown 表格', () => {
    renderWithProviders(
      <Markdown streaming>{'| 指标 | 值 |\n| --- | --- |\n| PE | 20 |'}</Markdown>
    );

    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByText(/\| 指标 \| 值 \|/)).toBeInTheDocument();
  });

  it('研究笔记复用安全 renderer', () => {
    renderWithProviders(
      <ResearchNotePreview content={'## 笔记\n\n<img src=x onerror=alert(1)>'} />
    );

    expect(screen.getByRole('heading', { name: '笔记' })).toBeInTheDocument();
    expect(document.querySelector('img')).toBeNull();
  });
});
