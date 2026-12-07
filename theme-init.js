/* Runs before the stylesheet is painted so there is no theme flash.
   Preferences are mirrored in localStorage by sidepanel.js:
   `ps-theme` = light / dark / system, `ps-ui` = classic / mono / glass. */
(function () {
  try {
    var root = document.documentElement;
    var preference = localStorage.getItem('ps-theme');
    var ui = localStorage.getItem('ps-ui');

    /* Older builds stored the UI style in ps-theme. */
    if (!ui && (preference === 'mono' || preference === 'glass')) {
      ui = preference;
      preference = 'system';
    }
    if (
      ui !== 'mono' &&
      ui !== 'glass' &&
      ui !== 'md3' &&
      ui !== 'gradient' &&
      ui !== 'minimal' &&
      ui !== 'enterprise' &&
      ui !== 'memphis' &&
      ui !== 'classic'
    ) {
      ui = 'classic';
    }

    var systemDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    var theme = (preference === 'light' || preference === 'dark')
      ? preference
      : (systemDark ? 'dark' : 'light');

    root.setAttribute('data-theme', theme);
    root.setAttribute('data-ui', ui);
  } catch (error) {
    document.documentElement.setAttribute('data-theme', 'light');
    document.documentElement.setAttribute('data-ui', 'classic');
  }
})();
