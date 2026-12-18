import type { ReactNode } from 'react';
import { usePublicPending } from './public-pending';

type FeedbackKind = 'loading' | 'empty' | 'error' | 'success' | 'info';
const titles: Record<FeedbackKind, string> = {
  loading: '資料載入中', empty: '目前沒有資料', error: '暫時無法完成操作',
  success: '操作結果', info: '資料提示',
};

// Presentation only: callers keep ownership of requests, retry and busy state.
export function Feedback({ kind, title = titles[kind], children, compact = false }: {
  kind: FeedbackKind; title?: string; children?: ReactNode; compact?: boolean;
}) {
  usePublicPending(kind === 'loading');
  return <div className={`ui-feedback ui-feedback--${kind}${compact ? ' ui-feedback--compact' : ''}`}
    role={kind === 'error' ? 'alert' : kind === 'empty' ? undefined : 'status'}>
    <strong className="ui-feedback-title">{title}</strong>
    {children && <div className="ui-feedback-detail">{children}</div>}
  </div>;
}
