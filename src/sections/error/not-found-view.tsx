import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';

import { RouterLink } from 'src/routes/components';

import { Logo } from 'src/components/logo';

// ----------------------------------------------------------------------

export function NotFoundView() {
  return (
    <>
      <Logo sx={{ position: 'fixed', top: 20, left: 20 }} />

      <Container
        sx={{
          py: 10,
          flexGrow: 1,
          display: 'flex',
          alignItems: 'center',
          flexDirection: 'column',
          justifyContent: 'center',
        }}
      >
        <Typography component="h1" variant="h3" sx={{ mb: 2 }}>
          404 · 页面不存在
        </Typography>

        <Typography sx={{ color: 'text.secondary', maxWidth: 480, textAlign: 'center' }}>
          链接可能已失效，或页面已移动。请检查地址，或返回首页继续研究。
        </Typography>

        <Box
          component="img"
          src={`${import.meta.env.BASE_URL}assets/illustrations/illustration-404.svg`}
          alt=""
          sx={{
            width: 320,
            height: 'auto',
            my: { xs: 5, sm: 10 },
          }}
        />

        <Box sx={{ display: 'flex', gap: 1.5 }}>
          {window.history.state?.idx > 0 && (
            <Button onClick={() => window.history.back()} size="large">
              返回上一页
            </Button>
          )}
          <Button component={RouterLink} href="/" size="large" variant="contained">
            返回首页
          </Button>
        </Box>
      </Container>
    </>
  );
}
