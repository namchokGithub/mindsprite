import { useOffline } from './offline-store';
export function OfflineSettings() {
  const { status, update } = useOffline();
  return (
    <section className="settings-section mt-6">
      <h2>Offline access</h2>
      <p role="status" className="mt-3 text-sm text-muted-foreground">
        {status}
      </p>
      <p className="mt-2 text-sm text-muted-foreground">
        Open the app online once and wait until it is ready. Your projects
        remain in browser storage; keep separate project backups.
      </p>
      {update && (
        <button
          className="mt-3 underline"
          onClick={() => {
            navigator.serviceWorker.addEventListener(
              'controllerchange',
              () => location.reload(),
              { once: true },
            );
            update.postMessage('SKIP_WAITING');
          }}
        >
          Apply downloaded update and reload
        </button>
      )}
    </section>
  );
}
