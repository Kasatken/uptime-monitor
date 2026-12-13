import { RefreshCw } from 'lucide-react';
import { isUnauthorized } from '../../lib/api-client';
import { cn } from '../../lib/cn';
import { Button } from './button';

interface LoadErrorProps {
  title: string;
  query: { error: Error | null; refetch: () => unknown };
  className?: string;
}

/** Shown instead of data that failed to load, so a broken API never looks like "no problems". */
export function LoadError({ title, query, className }: LoadErrorProps) {
  // an expired session redirects to the login page on its own
  if (isUnauthorized(query.error)) return null;

  return (
    <div
      role="alert"
      className={cn('flex flex-col items-center gap-3 px-6 py-10 text-center', className)}
    >
      <p className="text-lg font-bold">{title}</p>
      <p className="text-sm opacity-70">Сервер Vigil не ответил или вернул ошибку.</p>
      <Button onClick={() => void query.refetch()}>
        <RefreshCw /> Повторить
      </Button>
    </div>
  );
}
