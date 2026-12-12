import { useRef, useState, useLayoutEffect } from 'react';

/** 表单按目标 ID 挂载。卸载后使请求失效，不执行旧会话的成功回调。 */
export function useDialogSubmission() {
  const pending = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useLayoutEffect(
    () => () => {
      pending.current = false;
    },
    []
  );

  async function submit<T>(
    request: () => Promise<T>,
    onSuccess: (result: T) => void,
    fallback = '操作失败，请重试'
  ) {
    if (pending.current) return;
    pending.current = true;
    setSubmitting(true);
    setError('');
    try {
      const result = await request();
      if (pending.current) onSuccess(result);
    } catch (err) {
      if (pending.current) setError(err instanceof Error && err.message ? err.message : fallback);
    } finally {
      if (pending.current) {
        pending.current = false;
        setSubmitting(false);
      }
    }
  }

  return { submit, submitting, error, setError };
}
