import { useRouteError, isRouteErrorResponse } from 'react-router';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';

type ErrorBoundaryProps = {
  /** 仅用于本地排障；生产环境默认不输出异常细节。 */
  showDetails?: boolean;
};

export function ErrorBoundary({ showDetails = import.meta.env.DEV }: ErrorBoundaryProps) {
  const error = useRouteError();

  // 根路由失败时 App 及其主题已卸载。此处只用 MUI 默认主题同样提供的样式。
  return (
    <Box
      component="main"
      sx={{
        maxWidth: 'md',
        mx: 'auto',
        mt: '10vh',
        p: 3,
        typography: 'body1',
        color: 'text.primary',
        bgcolor: 'background.paper',
        borderRadius: 2,
        '& h1': { typography: 'h5', m: 0 },
        '& pre': { overflow: 'auto', p: 2, bgcolor: 'action.hover', borderRadius: 1 },
        '& p': { overflowWrap: 'anywhere' },
      }}
    >
      <div role="alert">{renderErrorMessage(error, showDetails)}</div>
      <Stack direction="row" spacing={1.5} sx={{ mt: 2 }}>
        <Button variant="contained" onClick={() => window.location.reload()}>
          重新加载
        </Button>
        <Button href={import.meta.env.BASE_URL}>返回首页</Button>
      </Stack>
    </Box>
  );
}

function parseStackTrace(stack?: string) {
  if (!stack) return { filePath: null, functionName: null };

  const filePathMatch = stack.match(/\/src\/[^?]+/);
  const functionNameMatch = stack.match(/at (\S+)/);

  return {
    filePath: filePathMatch ? filePathMatch[0] : null,
    functionName: functionNameMatch ? functionNameMatch[1] : null,
  };
}

function renderErrorMessage(error: unknown, showDetails: boolean) {
  if (isRouteErrorResponse(error)) {
    if (!showDetails) {
      return (
        <>
          <h1 className={errorBoundaryClasses.title}>页面暂时无法打开</h1>
          <p className={errorBoundaryClasses.message}>请稍后重试。</p>
        </>
      );
    }

    return (
      <>
        <h1 className={errorBoundaryClasses.title}>
          {error.status}: {error.statusText}
        </h1>
        <p className={errorBoundaryClasses.message}>
          {typeof error.data === 'string' ? error.data : error.statusText}
        </p>
      </>
    );
  }

  if (error instanceof Error) {
    if (!showDetails) {
      return (
        <>
          <h1 className={errorBoundaryClasses.title}>页面暂时无法打开</h1>
          <p className={errorBoundaryClasses.message}>请稍后重试。</p>
        </>
      );
    }

    const { filePath, functionName } = parseStackTrace(error.stack);

    return (
      <>
        <h1 className={errorBoundaryClasses.title}>Unexpected Application Error!</h1>
        <p className={errorBoundaryClasses.message}>
          {error.name}: {error.message}
        </p>
        <pre className={errorBoundaryClasses.details}>{error.stack}</pre>
        {(filePath || functionName) && (
          <p className={errorBoundaryClasses.filePath}>
            {filePath} ({functionName})
          </p>
        )}
      </>
    );
  }

  return (
    <h1 className={errorBoundaryClasses.title}>
      {showDetails ? 'Unknown Error' : '页面暂时无法打开'}
    </h1>
  );
}

// ----------------------------------------------------------------------

const errorBoundaryClasses = {
  title: 'error-boundary-title',
  details: 'error-boundary-details',
  message: 'error-boundary-message',
  filePath: 'error-boundary-file-path',
};
