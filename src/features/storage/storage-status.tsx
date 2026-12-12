import { Link } from 'react-router';
import { formatStorageBytes, useStorage } from './use-storage';

export function StorageStatus() {
  const { state } = useStorage();
  return (
    <Link
      to="/settings/storage"
      aria-label="Manage local storage"
      className="underline-offset-4 hover:underline"
      aria-live="polite"
    >
      {state.status === 'loading' && 'Storage: loading…'}
      {state.status === 'error' && 'Storage unavailable'}
      {state.status === 'ready' &&
        `Storage: ${formatStorageBytes(state.usage.bytes)} / 888 MB`}
    </Link>
  );
}
