import { memo } from 'react';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import type { AgentModelDiagnostic } from '../state/agent-state.types';

function modelPurposeLabel(purpose: string) {
  if (purpose === 'PLAN') return '研究规划';
  if (purpose === 'SUMMARIZE') return '会话整理';
  if (purpose === 'VERIFY') return '结论核验';
  if (purpose === 'CLASSIFY') return '问题理解';
  if (purpose === 'SYNTHESIZE') return '结论生成';
  return '模型调用';
}

function modelPhaseLabel(phase: AgentModelDiagnostic['phase']) {
  if (phase === 'REQUEST_DISPATCHED') return '请求已发送';
  if (phase === 'FIRST_PROVIDER_CHUNK') return '已收到首段响应';
  if (phase === 'REASONING') return '深度分析中';
  if (phase === 'DRAFT_STREAMING') return '草稿生成中';
  if (phase === 'STRUCTURED_REPAIR') return '结构化修复中';
  if (phase === 'PROVIDER_COMPLETED') return '等待结构化校验';
  if (phase === 'COMPLETED') return '结构化校验通过';
  if (phase === 'FAILED') return '调用失败';
  return '调用已开始';
}

function formatTokenCount(value: number | null | undefined) {
  return typeof value === 'number' && Number.isFinite(value) ? value.toLocaleString('zh-CN') : '—';
}

// 技术明细只投影公开的调用指标与枚举，不拼接提示词、草稿、推理或供应商错误原文。
function modelDiagnosticDetail(diagnostic: AgentModelDiagnostic) {
  const parts = [`第 ${formatTokenCount(diagnostic.attempt)} 次调用`];
  if (diagnostic.estimatedInputTokens !== undefined || diagnostic.phase === 'REQUEST_DISPATCHED') {
    const countSource =
      diagnostic.inputTokenCountSource === 'OPENAI_INPUT_TOKENS_API'
        ? 'OpenAI 供应商计数'
        : diagnostic.inputTokenCountSource === 'ANTHROPIC_COUNT_TOKENS_API'
          ? 'Anthropic 供应商计数'
          : diagnostic.inputTokenCountSource === 'LOCAL_CONSERVATIVE_V1'
            ? '本地保守估算'
            : '来源未知';
    const guardrail =
      diagnostic.runMaxCumulativeInputTokens === null
        ? 'Run 累计输入护栏未启用'
        : `Run 累计输入 ${formatTokenCount(diagnostic.runInputTokensUsedBeforeCall)} / ${formatTokenCount(diagnostic.runMaxCumulativeInputTokens)}`;
    parts.push(
      `消息 ${formatTokenCount(diagnostic.messageCount)} 条 · 单次上下文窗口 ${formatTokenCount(diagnostic.contextWindow)} · 本次最大输出 ${formatTokenCount(diagnostic.maxOutputTokens)}`,
      `输入预检 ${formatTokenCount(diagnostic.estimatedInputTokens)}（${countSource}，安全余量 ${formatTokenCount(diagnostic.inputTokenSafetyMarginTokens)}）`,
      `${guardrail} · 最坏路径预留 ${formatTokenCount(diagnostic.runInputReservationTokens)}`
    );
  }

  if (diagnostic.phase === 'COMPLETED') {
    const usage = diagnostic.usage;
    const source =
      diagnostic.usageSource === 'PREFLIGHT_ESTIMATE'
        ? '预检估算'
        : diagnostic.usageSource === 'PROVIDER_ACTUAL'
          ? '供应商实测'
          : '用量';
    parts.push(
      `耗时 ${formatTokenCount(diagnostic.durationMs)} ms · ${source}输入 ${formatTokenCount(usage?.inputTokens)} · 输出 ${formatTokenCount(usage?.outputTokens)}`
    );
    if (diagnostic.accountingWarnings?.length) parts.push('模型调用已成功，存在用量记账警告');
  }
  if (diagnostic.phase === 'FAILED') {
    parts.push(
      `错误码 ${diagnostic.error?.code ?? '—'}${diagnostic.willFallback ? ' · 将切换模型重试' : ''}`
    );
  }
  return parts.join('。');
}

export const ModelCallDetails = memo(function ModelDetails({
  diagnostics,
}: {
  diagnostics: AgentModelDiagnostic[];
}) {
  if (!diagnostics.length) return null;
  return (
    <Box
      component="details"
      aria-label="模型调用技术明细"
      sx={{ my: 1, border: 1, borderColor: 'divider', borderRadius: 1 }}
    >
      <Typography
        component="summary"
        variant="subtitle2"
        sx={{
          cursor: 'pointer',
          px: 1.25,
          py: 0.75,
          '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' },
        }}
      >
        模型调用技术明细
      </Typography>
      <Stack spacing={0.75} sx={{ px: 1.25, py: 1 }}>
        {diagnostics.map((diagnostic) => (
          <Box key={diagnostic.modelCallId} sx={{ minWidth: 0 }}>
            <Stack direction="row" spacing={0.75} alignItems="baseline" flexWrap="wrap">
              <Typography variant="caption" sx={{ fontWeight: 700 }}>
                {modelPurposeLabel(diagnostic.purpose)} · {diagnostic.model}
              </Typography>
              <Typography
                variant="caption"
                sx={{
                  color:
                    diagnostic.status === 'FAILED'
                      ? 'error.main'
                      : diagnostic.status === 'COMPLETED'
                        ? 'success.main'
                        : 'info.main',
                }}
              >
                {modelPhaseLabel(diagnostic.phase)}
              </Typography>
            </Stack>
            <Typography
              variant="caption"
              sx={{ display: 'block', color: 'text.secondary', overflowWrap: 'anywhere' }}
            >
              {modelDiagnosticDetail(diagnostic)}
            </Typography>
          </Box>
        ))}
      </Stack>
    </Box>
  );
});
