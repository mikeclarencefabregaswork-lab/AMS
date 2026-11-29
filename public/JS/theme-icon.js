(function synchronizeThemeIcons() {
  "use strict";

  var icons = {
    moon: '<svg class="theme-icon-change" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/></svg>',
    sun: '<svg class="theme-icon-change" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>',
  };

  function updateThemeIcons() {
    var darkMode = document.documentElement.dataset.theme === "dark";
    var iconName = darkMode ? "sun" : "moon";

    document.querySelectorAll("[data-theme-toggle]").forEach(function (button) {
      if (button.dataset.themeIcon === iconName) return;

      var screenReaderText = button.querySelector(".sr-only");
      var text = screenReaderText
        ? screenReaderText.textContent
        : darkMode
          ? "Switch to light mode"
          : "Switch to night mode";
      button.innerHTML = icons[iconName] + '<span class="sr-only"></span>';
      button.querySelector(".sr-only").textContent = text;
      button.dataset.themeIcon = iconName;
    });
  }

  var observer = new MutationObserver(updateThemeIcons);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
    childList: true,
    subtree: true,
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", updateThemeIcons, {
      once: true,
    });
  } else {
    updateThemeIcons();
  }
})();
