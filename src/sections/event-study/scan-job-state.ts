import type { ScanJobResult } from 'src/api/event-study';

export type ScanNotice = {
  title: string;
  message?: string;
  progress?: number;
  indeterminate?: boolean;
};

export function scanJobNotice(job: ScanJobResult): ScanNotice {
  switch (job.status) {
    case 'QUEUED':
      return { title: '扫描任务排队中', indeterminate: true };
    case 'DELAYED':
      return { title: '扫描任务等待重试', indeterminate: true };
    case 'RUNNING':
      return {
        title: '信号扫描中',
        progress: job.progress / 100,
        indeterminate: !Number.isFinite(job.progress),
      };
    case 'COMPLETED': {
      const count = job.result?.signalsGenerated;
      return {
        title: '扫描完成',
        message: count == null ? '未返回生成信号数量' : `共生成信号 ${count} 条`,
        progress: 1,
      };
    }
    case 'FAILED':
      return { title: '扫描失败', message: job.failedReason || '未返回失败原因' };
    default:
      return { title: '扫描状态未知', message: '请稍后重新查询任务状态。' };
  }
}
