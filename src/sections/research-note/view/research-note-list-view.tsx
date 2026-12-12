import type { ResearchNote } from 'src/api/research-note';

import { useSearchParams } from 'react-router';
import { useRef, useMemo, useState, useEffect, useCallback } from 'react';

import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import Card from '@mui/material/Card';
import Menu from '@mui/material/Menu';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Skeleton from '@mui/material/Skeleton';
import MenuItem from '@mui/material/MenuItem';
import Pagination from '@mui/material/Pagination';
import Typography from '@mui/material/Typography';
import ListItemText from '@mui/material/ListItemText';
import ListItemIcon from '@mui/material/ListItemIcon';

import { useRouter } from 'src/routes/hooks';

import { parseListPage, parseListOption } from 'src/utils/list-params';

import { DashboardContent } from 'src/layouts/dashboard';
import { listNotes, getUserTags } from 'src/api/research-note';

import { Iconify } from 'src/components/iconify';
import { PageHeader } from 'src/components/page-header';

import { NOTE_TEMPLATES } from '../templates';
import { ResearchNoteCard } from '../research-note-card';
import { ResearchNoteTable } from '../research-note-table';
import { hasNoteListFilters, ResearchNoteListToolbar } from '../research-note-list-toolbar';

import type { ViewMode, NoteListFilters } from '../research-note-list-toolbar';

// ----------------------------------------------------------------------

const PAGE_SIZE = 12;
const VIEW_MODE_KEY = 'research-note-view-mode';

const DEFAULT_FILTERS: NoteListFilters = {
  tags: [],
  tsCode: '',
  keyword: '',
  sortBy: 'updatedAt',
  dateRange: '',
  pinnedOnly: false,
  hasStock: false,
};

function readViewMode(): ViewMode {
  if (typeof window === 'undefined') return 'card';
  const v = window.localStorage.getItem(VIEW_MODE_KEY);
  return v === 'table' ? 'table' : 'card';
}

function parseFiltersFromUrl(params: URLSearchParams): NoteListFilters {
  return {
    keyword: params.get('keyword') ?? '',
    tsCode: params.get('tsCode') ?? '',
    tags: params.has('tag')
      ? params.getAll('tag').filter(Boolean)
      : (params.get('tags')?.split(',').filter(Boolean) ?? []),
    sortBy: parseListOption(params.get('sortBy'), ['updatedAt', 'createdAt'] as const, 'updatedAt'),
    dateRange: parseListOption(
      params.get('dateRange'),
      ['today', '7d', '30d', 'month'] as const,
      ''
    ),
    pinnedOnly: params.get('pinned') === '1',
    hasStock: params.get('hasStock') === '1',
  };
}

function filtersToUrl(filters: NoteListFilters, page: number): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.keyword) params.set('keyword', filters.keyword);
  if (filters.tsCode) params.set('tsCode', filters.tsCode);
  filters.tags.forEach((tag) => params.append('tag', tag));
  if (filters.sortBy !== 'updatedAt') params.set('sortBy', filters.sortBy);
  if (filters.dateRange) params.set('dateRange', filters.dateRange);
  if (filters.pinnedOnly) params.set('pinned', '1');
  if (filters.hasStock) params.set('hasStock', '1');
  if (page > 1) params.set('page', String(page));
  return params;
}

// 与服务端创建时间查询一致，范围为 UTC 自然日，含首尾两天。
export function noteCreatedRange(key: NoteListFilters['dateRange'], now = new Date()) {
  if (!['today', '7d', '30d', 'month'].includes(key)) return {};
  const from = new Date(now);
  if (key === 'month') from.setUTCDate(1);
  else if (key === '7d' || key === '30d')
    from.setUTCDate(from.getUTCDate() - (key === '7d' ? 6 : 29));
  const compact = (date: Date) => date.toISOString().slice(0, 10).replace(/-/g, '');
  return { since: compact(from), until: compact(now) };
}

export function ResearchNoteListView() {
  const router = useRouter();
  const [searchParams, setSearchParams] = useSearchParams();

  const [notes, setNotes] = useState<ResearchNote[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [availableTags, setAvailableTags] = useState<string[]>([]);
  const [createMenuEl, setCreateMenuEl] = useState<HTMLElement | null>(null);

  const filters = useMemo(() => parseFiltersFromUrl(searchParams), [searchParams]);
  const page = parseListPage(
    searchParams.get('page'),
    1,
    Math.floor(Number.MAX_SAFE_INTEGER / PAGE_SIZE)
  );
  const invalidParams =
    (searchParams.has('page') && searchParams.get('page') !== String(page)) ||
    (searchParams.has('sortBy') && searchParams.get('sortBy') !== filters.sortBy) ||
    (searchParams.has('dateRange') && searchParams.get('dateRange') !== filters.dateRange);
  const isFiltered = hasNoteListFilters(filters);
  const [viewMode, setViewMode] = useState<ViewMode>(readViewMode);

  const updateUrl = useCallback(
    (next: NoteListFilters, nextPage = 1) => {
      setSearchParams(filtersToUrl(next, nextPage), { replace: true });
    },
    [setSearchParams]
  );

  const handleFilterChange = (next: NoteListFilters) => updateUrl(next, 1);

  const handleResetFilters = () => updateUrl(DEFAULT_FILTERS, 1);

  const handleViewModeChange = (mode: ViewMode) => {
    setViewMode(mode);
    try {
      window.localStorage.setItem(VIEW_MODE_KEY, mode);
    } catch {
      /* ignore */
    }
  };

  const handlePageChange = (nextPage: number) => updateUrl(filters, nextPage);

  const requestId = useRef(0);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previousFilters = useRef(filters);

  const fetchNotes = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError('');
    try {
      const data = await listNotes({
        page,
        pageSize: PAGE_SIZE,
        tags: filters.tags.length > 0 ? filters.tags : undefined,
        tsCode: filters.tsCode || undefined,
        keyword: filters.keyword || undefined,
        sortBy: filters.sortBy,
        sortOrder: 'desc',
        ...noteCreatedRange(filters.dateRange),
        pinnedOnly: filters.pinnedOnly || undefined,
        hasStock: filters.hasStock || undefined,
      });
      if (requestId.current !== id) return;
      const lastPage = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
      if (page > lastPage) {
        requestId.current += 1;
        updateUrl(filters, lastPage);
        return;
      }
      setNotes(data.notes);
      setTotal(data.total);
    } catch (err) {
      if (requestId.current !== id) return;
      setNotes([]);
      setTotal(0);
      setError(err instanceof Error ? err.message : '获取笔记列表失败');
    } finally {
      if (requestId.current === id) setLoading(false);
    }
  }, [filters, page, updateUrl]);

  useEffect(() => {
    let cancelled = false;
    getUserTags()
      .then((data) => {
        if (cancelled) return;
        setAvailableTags(data.tags);
      })
      .catch(() => {
        /* non-critical */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const submitSearch = useCallback(() => {
    if (searchTimer.current == null) return;
    clearTimeout(searchTimer.current);
    searchTimer.current = null;
    void fetchNotes();
  }, [fetchNotes]);

  useEffect(() => {
    if (invalidParams) {
      updateUrl(filters, page);
      return undefined;
    }
    const previous = previousFilters.current;
    previousFilters.current = filters;
    if (previous.keyword !== filters.keyword || previous.tsCode !== filters.tsCode) {
      setLoading(true);
      searchTimer.current = setTimeout(submitSearch, 300);
    } else {
      void fetchNotes();
    }
    return () => {
      requestId.current += 1;
      if (searchTimer.current != null) clearTimeout(searchTimer.current);
      searchTimer.current = null;
    };
  }, [fetchNotes, filters, submitSearch, invalidParams, updateUrl, page]);

  const totalPages = Math.ceil(total / PAGE_SIZE);

  const handleCreate = (templateId: string) => {
    setCreateMenuEl(null);
    router.push(`/research/notes/new${templateId !== 'blank' ? `?template=${templateId}` : ''}`);
  };

  return (
    <DashboardContent>
      <PageHeader
        title="研究笔记"
        action={
          <Box>
            <Button
              variant="contained"
              onClick={(e) => setCreateMenuEl(e.currentTarget)}
              startIcon={<Iconify icon="solar:add-circle-bold" />}
              endIcon={<Iconify icon="solar:alt-arrow-down-bold" width={14} />}
            >
              新建笔记
            </Button>
            <Menu
              anchorEl={createMenuEl}
              open={Boolean(createMenuEl)}
              onClose={() => setCreateMenuEl(null)}
            >
              {NOTE_TEMPLATES.map((tpl) => (
                <MenuItem key={tpl.id} onClick={() => handleCreate(tpl.id)}>
                  <ListItemIcon>
                    <Iconify icon={tpl.icon} width={18} />
                  </ListItemIcon>
                  <ListItemText primary={tpl.name} secondary={tpl.description} />
                </MenuItem>
              ))}
            </Menu>
          </Box>
        }
        sx={{ mb: 4 }}
      />

      {error && (
        <Alert
          severity="error"
          sx={{ mb: 3 }}
          onClose={() => setError('')}
          action={
            <Button color="inherit" size="small" onClick={fetchNotes}>
              重试
            </Button>
          }
        >
          {error}
        </Alert>
      )}

      <Card variant="outlined">
        <ResearchNoteListToolbar
          availableTags={availableTags}
          filters={filters}
          viewMode={viewMode}
          onViewModeChange={handleViewModeChange}
          onFilterChange={handleFilterChange}
          onSearch={submitSearch}
          onResetFilters={handleResetFilters}
          trashDisabled
        />
      </Card>

      {error ? null : loading ? (
        <Grid container spacing={2} sx={{ mt: 1 }}>
          {Array.from({ length: 6 }).map((_, i) => (
            <Grid key={i} size={{ xs: 12, md: 6, lg: 4 }}>
              <Skeleton variant="rectangular" height={200} sx={{ borderRadius: 2 }} />
            </Grid>
          ))}
        </Grid>
      ) : notes.length === 0 ? (
        <Box sx={{ py: 10, textAlign: 'center' }}>
          <Iconify
            icon="solar:document-text-bold"
            width={48}
            sx={{ color: 'text.disabled', mb: 1 }}
          />
          <Typography color="text.secondary" sx={{ mb: 1 }}>
            {isFiltered ? '没有符合当前条件的笔记' : '还没有研究笔记'}
          </Typography>
          <Typography variant="caption" color="text.disabled">
            {isFiltered ? '请调整或清空筛选条件' : '从一份模板开始，记录今天的市场观察'}
          </Typography>
        </Box>
      ) : viewMode === 'table' ? (
        <ResearchNoteTable notes={notes} />
      ) : (
        <Grid container spacing={2} sx={{ mt: 1 }}>
          {notes.map((note) => (
            <Grid key={note.id} size={{ xs: 12, md: 6, lg: 4 }}>
              <ResearchNoteCard note={note} />
            </Grid>
          ))}
        </Grid>
      )}

      {!loading && totalPages > 1 && (
        <Box sx={{ mt: 4, display: 'flex', justifyContent: 'center' }}>
          <Pagination
            count={totalPages}
            page={page}
            onChange={(_, p) => handlePageChange(p)}
            color="primary"
          />
        </Box>
      )}
    </DashboardContent>
  );
}
