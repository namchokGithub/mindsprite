import { create } from 'zustand';
export const useOffline = create<{
  status: string;
  update: ServiceWorker | null;
}>(() => ({ status: 'Offline support is preparing…', update: null }));
let started = false;
export function startOfflineSupport() {
  if (started) return;
  started = true;
  if (!import.meta.env.PROD) {
    useOffline.setState({
      status: 'Offline support is available in production builds.',
    });
    return;
  }
  if (!('serviceWorker' in navigator)) {
    useOffline.setState({
      status: 'Offline caching is unavailable in this browser.',
    });
    return;
  }
  void navigator.serviceWorker
    .register(`${import.meta.env.BASE_URL}sw.js`, {
      scope: import.meta.env.BASE_URL,
    })
    .then((registration) => {
      const update = () => {
        if (registration.waiting && registration.active) {
          useOffline.setState({
            update: registration.waiting,
            status:
              'Update downloaded. Apply it before using this version offline.',
          });
        } else if (registration.active?.state === 'activated') {
          useOffline.setState({
            update: null,
            status: 'Ready for offline use on this device.',
          });
        }
      };
      const watchInstalling = () => {
        const installing = registration.installing;
        installing?.addEventListener('statechange', () => {
          update();
          if (installing.state === 'redundant')
            useOffline.setState({
              status:
                'Offline caching failed. Check your connection and reload to retry.',
            });
        });
      };
      update();
      watchInstalling();
      registration.addEventListener('updatefound', watchInstalling);
    })
    .catch(() =>
      useOffline.setState({
        status:
          'Offline caching failed. Check your connection and reload to retry.',
      }),
    );
}
