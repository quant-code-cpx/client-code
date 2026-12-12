/** 由测试显式控制请求完成顺序和失败时机。 */
export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

export type Deferred<T> = ReturnType<typeof deferred<T>>;
