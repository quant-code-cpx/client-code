import type { StrategyTemplate } from 'src/api/backtest';
import type { StrategyDraft } from 'src/api/strategy-draft';

import { useRef, useMemo, useState, useEffect, useCallback } from 'react';

import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Skeleton from '@mui/material/Skeleton';
import Snackbar from '@mui/material/Snackbar';
import Typography from '@mui/material/Typography';

import { useRouter } from 'src/routes/hooks';

import { useAuth } from 'src/auth';
import { DashboardContent } from 'src/layouts/dashboard';
import { createRun, getStrategyTemplates } from 'src/api/backtest';

import { BacktestConfigForm } from '../backtest-config-form';
import { useAutoValidate } from '../hooks/use-auto-validate';
import { BacktestDraftDrawer } from '../backtest-draft-drawer';
import { BacktestTemplateCards } from '../backtest-template-cards';
import { BacktestValidatePanel } from '../backtest-validate-panel';
import { BacktestSubmitSummary } from '../backtest-submit-summary';
import { BacktestWorkbenchHeader } from './backtest-workbench-header';
import { BacktestStrategyConfigPanel } from '../backtest-strategy-config-panel';
import { restoreBacktestForm, isStrategyTemplateId } from '../utils/strategy-config';
import {
  toApiDate,
  buildDefaultForm,
  buildDefaultStrategyConfig,
  BACKTEST_AUTOSAVE_KEY_PREFIX,
} from '../constants';
import {
  toLocalAutoSavedDraft,
  readLocalAutoSavedDraft,
  writeLocalAutoSavedDraft,
} from '../utils/local-auto-saved-draft';

import type { BacktestRunForm, StrategyTemplateId } from '../types';

// ----------------------------------------------------------------------

type BacktestWorkbenchState = Partial<BacktestRunForm> & {
  missingFields?: string[];
  templateId?: string;
  strategyType?: string;
};

function buildInitialForm() {
  return {
    ...buildDefaultForm(),
    strategyConfig: buildDefaultStrategyConfig('SCREENING_ROTATION'),
  };
}

function normalizeTemplateId(templateId: string | undefined): StrategyTemplateId {
  if (templateId && isStrategyTemplateId(templateId)) return templateId;
  return 'SCREENING_ROTATION';
}

export function BacktestWorkbenchView() {
  const router = useRouter();
  const { userProfile } = useAuth();

  const [templates, setTemplates] = useState<StrategyTemplate[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(true);
  const [templateError, setTemplateError] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] =
    useState<StrategyTemplateId>('SCREENING_ROTATION');
  const [form, setForm] = useState<BacktestRunForm>(buildInitialForm);
  const [costRevision, setCostRevision] = useState(0);
  const [costValid, setCostValid] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [missingFields, setMissingFields] = useState<string[]>([]);
  const confirmDefaults = missingFields.length > 0;
  const [error, setError] = useState('');
  const [draftDrawerOpen, setDraftDrawerOpen] = useState(false);
  const [autoSavedDraft, setAutoSavedDraft] = useState<StrategyDraft | null>(null);
  const [autoSaveEnabled, setAutoSaveEnabled] = useState(false);
  const [restoreSnackbarOpen, setRestoreSnackbarOpen] = useState(false);
  const [submitSnackbarOpen, setSubmitSnackbarOpen] = useState(false);
  const [submittedRunId, setSubmittedRunId] = useState('');
  const [runningRefreshToken, setRunningRefreshToken] = useState(0);
  const loadedAutoSaveKeyRef = useRef<string | null>(null);

  const autoSaveStorageKey = `${BACKTEST_AUTOSAVE_KEY_PREFIX}:${userProfile?.id ?? 'anonymous'}`;

  const currentConfig = useMemo(
    () => ({ ...form, strategyType: selectedTemplateId }),
    [form, selectedTemplateId]
  );

  const emptyPool = form.universe === 'CUSTOM' && !form.customUniverseTsCodes.length;
  const missingConditions =
    selectedTemplateId === 'FACTOR_SCREENING_ROTATION' &&
    (!Array.isArray(form.strategyConfig.conditions) || !form.strategyConfig.conditions.length);
  const missingStock =
    selectedTemplateId === 'MA_CROSS_SINGLE' &&
    (typeof form.strategyConfig.tsCode !== 'string' || !form.strategyConfig.tsCode.trim());
  const inputIssue = !costValid
    ? '请补全交易成本并确保各项为非负数'
    : missingStock
      ? '请先选择均线择时策略的股票'
      : emptyPool
        ? '请在自定义股票池中至少选择一只股票'
        : missingConditions
          ? '缺少筛选条件，请从因子选股页面发起回测'
          : '';
  const validateQuery = useMemo(
    () => ({
      strategyType: selectedTemplateId,
      strategyConfig:
        selectedTemplateId === 'CUSTOM_POOL_REBALANCE'
          ? { ...form.strategyConfig, tsCodes: form.customUniverseTsCodes }
          : ['SCREENING_ROTATION', 'FACTOR_RANKING'].includes(selectedTemplateId)
            ? { ...form.strategyConfig, minDaysListed: form.minDaysListed }
            : form.strategyConfig,
      startDate: toApiDate(form.startDate),
      endDate: toApiDate(form.endDate),
      benchmarkTsCode: form.benchmarkTsCode,
      universe: form.universe,
      ...(form.universe === 'CUSTOM' ? { customUniverseTsCodes: form.customUniverseTsCodes } : {}),
      initialCapital: form.initialCapital,
      rebalanceFrequency: form.rebalanceFrequency,
      priceMode: form.priceMode,
      enableTradeConstraints: form.enableTradeConstraints,
    }),
    [form, selectedTemplateId]
  );

  const { validation, validationError, validating, validateNow, validationStale, resetValidation } =
    useAutoValidate({
      query: validateQuery,
      enabled: Boolean(form.startDate && form.endDate && selectedTemplateId && !inputIssue),
      debounceMs: 800,
    });

  const loadTemplates = useCallback(async () => {
    setLoadingTemplates(true);
    setTemplateError('');
    try {
      const response = await getStrategyTemplates();
      const nextTemplates = response.templates ?? [];
      setTemplates(nextTemplates);
      setSelectedTemplateId((current) => {
        if (
          current === 'FACTOR_SCREENING_ROTATION' ||
          nextTemplates.length === 0 ||
          nextTemplates.some((template) => template.id === current)
        ) {
          return current;
        }

        const firstTemplate = nextTemplates.find((item) => item.id !== 'FACTOR_SCREENING_ROTATION');
        if (!firstTemplate) return current;
        setForm((prev) => ({
          ...prev,
          strategyConfig: buildDefaultStrategyConfig(firstTemplate.id, firstTemplate.defaultConfig),
        }));
        return firstTemplate.id;
      });
    } catch (err) {
      setTemplates([]);
      setTemplateError(err instanceof Error ? err.message : '策略模板加载失败');
    } finally {
      setLoadingTemplates(false);
    }
  }, []);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  const loadDraftConfig = useCallback(
    (config: Record<string, unknown>, templateId: string) => {
      const nextTemplateId = normalizeTemplateId(templateId);
      setMissingFields([]);
      setCostRevision((value) => value + 1);
      setCostValid(true);
      setSelectedTemplateId(nextTemplateId);
      setForm(restoreBacktestForm(nextTemplateId, config));
      resetValidation();
      setDraftDrawerOpen(false);
      setRestoreSnackbarOpen(false);
      setAutoSaveEnabled(true);
    },
    [resetValidation]
  );

  useEffect(() => {
    const state = window.history.state?.usr as BacktestWorkbenchState | undefined;
    if (state?.strategyType || state?.templateId) {
      const nextTemplateId = normalizeTemplateId(state.templateId ?? state.strategyType);
      loadDraftConfig(state, nextTemplateId);
      setMissingFields(state.missingFields ?? []);
    }
  }, [loadDraftConfig]);

  useEffect(() => {
    const localDraft = readLocalAutoSavedDraft(autoSaveStorageKey);
    loadedAutoSaveKeyRef.current = autoSaveStorageKey;
    setAutoSavedDraft(localDraft);
    setRestoreSnackbarOpen(Boolean(localDraft));
    setAutoSaveEnabled(!localDraft);
  }, [autoSaveStorageKey]);

  useEffect(() => {
    if (confirmDefaults || !autoSaveEnabled || loadedAutoSaveKeyRef.current !== autoSaveStorageKey)
      return undefined;

    const timer = window.setTimeout(() => {
      const updatedAt = new Date().toISOString();
      writeLocalAutoSavedDraft(autoSaveStorageKey, currentConfig, updatedAt);
      setAutoSavedDraft(toLocalAutoSavedDraft(currentConfig, updatedAt));
    }, 2000);

    return () => {
      window.clearTimeout(timer);
    };
  }, [autoSaveEnabled, autoSaveStorageKey, currentConfig, confirmDefaults]);

  const fieldErrors = useMemo(
    () =>
      Object.fromEntries(
        (validation?.fieldErrors ?? []).map((fieldError) => [fieldError.path, fieldError.message])
      ),
    [validation?.fieldErrors]
  );

  const handleTemplateSelect = useCallback(
    (templateId: string) => {
      const nextTemplateId = normalizeTemplateId(templateId);
      const template = templates.find((item) => item.id === nextTemplateId);
      setSelectedTemplateId(nextTemplateId);
      setForm((prev) => ({
        ...prev,
        universe: nextTemplateId === 'CUSTOM_POOL_REBALANCE' ? 'CUSTOM' : prev.universe,
        strategyConfig: buildDefaultStrategyConfig(nextTemplateId, template?.defaultConfig),
      }));
      resetValidation();
    },
    [resetValidation, templates]
  );

  const handleFormChange = useCallback(
    (updates: Partial<BacktestRunForm>) => {
      setForm((prev) => {
        const next = { ...prev, ...updates };
        if (updates.customUniverseTsCodes && selectedTemplateId === 'CUSTOM_POOL_REBALANCE') {
          next.strategyConfig = { ...next.strategyConfig, tsCodes: updates.customUniverseTsCodes };
        }
        return next;
      });
    },
    [selectedTemplateId]
  );

  const handleManualValidate = useCallback(async () => {
    if (inputIssue) return;
    setError('');
    await validateNow();
  }, [inputIssue, validateNow]);

  const handleSubmit = useCallback(async () => {
    if (
      submitting ||
      inputIssue ||
      confirmDefaults ||
      !validation?.isValid ||
      validation.errors.length > 0 ||
      validationStale
    )
      return;

    setSubmitting(true);
    setError('');
    try {
      const response = await createRun({
        ...validateQuery,
        name: form.name || undefined,
        commissionRate: form.commissionRate,
        stampDutyRate: form.stampDutyRate,
        minCommission: form.minCommission,
        slippageBps: form.slippageBps,
        maxPositions: form.maxPositions,
        maxWeightPerStock: form.maxWeightPerStock,
        minDaysListed: form.minDaysListed,
        enableT1Restriction: form.enableT1Restriction,
        partialFillEnabled: form.partialFillEnabled,
      });
      setSubmittedRunId(response.runId);
      setSubmitSnackbarOpen(true);
      setRunningRefreshToken((value) => value + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : '提交失败');
    } finally {
      setSubmitting(false);
    }
  }, [confirmDefaults, form, inputIssue, submitting, validateQuery, validation, validationStale]);

  const selectableTemplates = templates.filter(
    (item) =>
      item.id !== 'FACTOR_SCREENING_ROTATION' ||
      (selectedTemplateId === item.id && !missingConditions)
  );

  return (
    <DashboardContent>
      <BacktestWorkbenchHeader
        runningRefreshToken={runningRefreshToken}
        onOpenDraft={() => setDraftDrawerOpen(true)}
        onOpenRun={(runId) => router.push(`/backtest/runs/${runId}`)}
        onOpenWalkForward={() => router.push('/backtest/walk-forward')}
        onOpenComparison={() => router.push('/backtest/comparison/create')}
      />

      {confirmDefaults && (
        <Alert
          severity="warning"
          sx={{ mb: 2 }}
          action={
            <Button size="small" color="inherit" onClick={() => setMissingFields([])}>
              已核对配置
            </Button>
          }
        >
          原任务未提供{missingFields.join('、')}。已使用表单默认值，请核对并补齐缺失参数后再提交。
        </Alert>
      )}

      {error ? (
        <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError('')}>
          {error}
        </Alert>
      ) : null}

      <Box sx={{ mb: 3 }}>
        <Typography variant="subtitle1" sx={{ mb: 2, fontWeight: 600 }}>
          选择策略模板
        </Typography>
        {loadingTemplates ? (
          <Grid container spacing={2}>
            {Array.from({ length: 4 }).map((_, index) => (
              <Grid key={index} size={{ xs: 12, sm: 6, md: 3 }}>
                <Skeleton variant="rounded" height={48} />
              </Grid>
            ))}
          </Grid>
        ) : null}

        {!loadingTemplates && templateError ? (
          <Alert severity="error" action={<Button onClick={loadTemplates}>重试</Button>}>
            {templateError}
          </Alert>
        ) : null}

        {!loadingTemplates && !templateError && selectableTemplates.length === 0 ? (
          <Alert severity="warning" action={<Button onClick={loadTemplates}>重试</Button>}>
            模板服务暂不可用，请稍后再试。
          </Alert>
        ) : null}

        {!loadingTemplates && !templateError && selectableTemplates.length > 0 ? (
          <BacktestTemplateCards
            templates={selectableTemplates}
            selectedTemplateId={selectedTemplateId}
            onSelect={handleTemplateSelect}
          />
        ) : null}
      </Box>

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 7 }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <BacktestConfigForm
              costRevision={costRevision}
              onCostValidChange={setCostValid}
              form={form}
              fieldErrors={fieldErrors}
              dateBounds={validation?.stats}
              onChange={handleFormChange}
            />
            <BacktestStrategyConfigPanel
              selectedTemplateId={selectedTemplateId}
              form={form}
              onChange={handleFormChange}
            />
          </Box>
        </Grid>

        <Grid size={{ xs: 12, md: 5 }}>
          <Box
            sx={(theme) => ({
              display: 'flex',
              flexDirection: 'column',
              gap: 3,
              position: 'sticky',
              top: `calc(${theme.mixins.toolbar.minHeight}px + ${theme.spacing(2)})`,
            })}
          >
            {(inputIssue || validationError) && (
              <Alert severity="warning">{inputIssue || validationError}</Alert>
            )}
            <BacktestValidatePanel
              validation={inputIssue ? null : validation}
              loading={validating}
              stale={validationStale}
              onOpenRun={(runId) => router.push(`/backtest/runs/${runId}`)}
            />
            <BacktestSubmitSummary
              form={form}
              selectedTemplateId={selectedTemplateId}
              validation={inputIssue ? null : validation}
              validating={validating}
              validationStale={validationStale}
              needsConfirmation={confirmDefaults}
              invalidInput={Boolean(inputIssue)}
              submitting={submitting}
              onValidate={handleManualValidate}
              onSubmit={handleSubmit}
            />
          </Box>
        </Grid>
      </Grid>

      <BacktestDraftDrawer
        open={draftDrawerOpen}
        onClose={() => setDraftDrawerOpen(false)}
        autoSavedDraft={autoSavedDraft}
        onLoadDraft={loadDraftConfig}
      />

      <Snackbar
        open={restoreSnackbarOpen}
        autoHideDuration={6000}
        onClose={() => {
          setRestoreSnackbarOpen(false);
          setAutoSaveEnabled(true);
        }}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert
          severity="info"
          onClose={() => {
            setRestoreSnackbarOpen(false);
            setAutoSaveEnabled(true);
          }}
          action={
            <Button
              color="inherit"
              size="small"
              onClick={() => {
                if (autoSavedDraft) {
                  const { strategyType } = autoSavedDraft.config as { strategyType?: string };
                  loadDraftConfig(autoSavedDraft.config, strategyType ?? 'SCREENING_ROTATION');
                }
              }}
            >
              恢复
            </Button>
          }
        >
          检测到上次未提交的配置，可一键恢复。
        </Alert>
      </Snackbar>

      <Snackbar
        open={submitSnackbarOpen}
        autoHideDuration={6000}
        onClose={() => setSubmitSnackbarOpen(false)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert
          severity="success"
          onClose={() => setSubmitSnackbarOpen(false)}
          action={
            <Button
              color="inherit"
              size="small"
              onClick={() => {
                setSubmitSnackbarOpen(false);
                router.push(`/backtest/runs/${submittedRunId}`);
              }}
            >
              查看进度
            </Button>
          }
        >
          回测任务已提交，你可以继续调整参数。
        </Alert>
      </Snackbar>
    </DashboardContent>
  );
}
