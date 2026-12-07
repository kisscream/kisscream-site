(() => {
  const key = 'kisscream.electrical.reading-mode';
  const root = document.documentElement;
  let button;
  const readPreference = () => {
    try {
      return localStorage.getItem(key) === 'eye';
    } catch {
      return root.dataset.readingMode === 'eye';
    }
  };
  const apply = enabled => {
    if (enabled) root.dataset.readingMode = 'eye';
    else delete root.dataset.readingMode;
    button?.setAttribute('aria-pressed', String(enabled));
  };

  apply(readPreference());
  document.addEventListener('DOMContentLoaded', () => {
    button = document.querySelector('.reading-mode');
    if (!button) return;

    apply(readPreference());
    button.hidden = false;
    button.addEventListener('click', () => {
      const enabled = root.dataset.readingMode !== 'eye';
      apply(enabled);
      try {
        localStorage.setItem(key, enabled ? 'eye' : 'default');
      } catch {
        // Keep the selection for this page when storage is unavailable.
      }
    });
  });
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) apply(readPreference());
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) apply(readPreference());
  });
})();
