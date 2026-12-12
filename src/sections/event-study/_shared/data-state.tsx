import type { ReactNode } from 'react';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Skeleton from '@mui/material/Skeleton';

import { EmptyContent } from 'src/components/empty-content';

// ----------------------------------------------------------------------

type Props = {
  loading?: boolean;
  error?: string;
  empty?: boolean;
  emptyText?: string;
  emptyAction?: ReactNode;
  onRetry?: () => void;
  skeletonHeight?: number;
  children?: ReactNode;
};

export function DataState({
  loading,
  error,
  empty,
  emptyText = '暂无数据',
  emptyAction,
  onRetry,
  skeletonHeight = 280,
  children,
}: Props) {
  if (loading) {
    return <Skeleton variant="rectangular" height={skeletonHeight} sx={{ borderRadius: 1.5 }} />;
  }

  if (error) {
    return (
      <Alert
        severity="error"
        action={
          onRetry ? (
            <Button size="small" color="inherit" onClick={onRetry}>
              重试
            </Button>
          ) : undefined
        }
      >
        {error}
      </Alert>
    );
  }

  if (empty) {
    return <EmptyContent title={emptyText} action={emptyAction} />;
  }

  return <>{children}</>;
}
