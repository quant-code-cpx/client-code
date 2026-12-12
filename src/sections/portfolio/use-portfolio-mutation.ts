import { useState, useContext, createContext } from 'react';

type PendingMutations = WeakMap<object, Map<string, string>>;
export const PortfolioMutationContext = createContext<PendingMutations | null>(null);

// 切换标签或刷新面板不会遗失结果未明的请求。离开组合时释放，不跨用户或持久化存储交易内容。
export function usePortfolioMutation() {
  const shared = useContext(PortfolioMutationContext);
  const [local] = useState<PendingMutations>(() => new WeakMap());
  const pending = shared ?? local;
  return async function submit<T extends object>(
    input: T,
    newKey: () => string,
    save: (request: T & { idempotencyKey: string }) => Promise<unknown>
  ) {
    const signature = JSON.stringify(input);
    const commands = pending.get(save) ?? new Map<string, string>();
    pending.set(save, commands);
    const key = commands.get(signature) ?? newKey();
    commands.set(signature, key);
    await save({ ...input, idempotencyKey: key });
    if (commands.get(signature) === key) commands.delete(signature);
  };
}
