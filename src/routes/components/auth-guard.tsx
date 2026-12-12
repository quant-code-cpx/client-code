import { lazy, Suspense } from 'react';
import { Navigate, useLocation } from 'react-router';

import { useAuth } from 'src/auth';

// ----------------------------------------------------------------------

const ChangePasswordDialog = lazy(() =>
  import('src/sections/profile/change-password-dialog').then(
    ({ ChangePasswordDialog: Dialog }) => ({
      default: Dialog,
    })
  )
);

type AuthGuardProps = {
  children: React.ReactNode;
};

/**
 * 路由守卫：未登录则重定向到 /sign-in，
 * 同时保存目标路径，登录后可回跳。
 */
export function AuthGuard({ children }: AuthGuardProps) {
  const { isAuthenticated, isLoading, mustChangePassword, signOut } = useAuth();
  const location = useLocation();

  // 等待初始化完成（校验本地 token），避免闪跳
  if (isLoading) {
    return null;
  }

  if (
    !isAuthenticated &&
    import.meta.env.MODE !== 'screenshot' &&
    import.meta.env.VITE_DEMO_MODE !== 'true'
  ) {
    return <Navigate to="/sign-in" state={{ from: location }} replace />;
  }

  if (isAuthenticated && mustChangePassword) {
    return (
      <Suspense fallback={null}>
        <ChangePasswordDialog open required onClose={() => void signOut()} />
      </Suspense>
    );
  }

  return <>{children}</>;
}
