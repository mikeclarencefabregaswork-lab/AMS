(function installSmoothSearch() {
  "use strict";

  var nativeAddEventListener = EventTarget.prototype.addEventListener;
  var pendingSearch = null;
  var searchDelay = 180;

  function isSearchInput(element) {
    return Boolean(
      element &&
      typeof element.matches === "function" &&
      element.matches('input[type="search"]') &&
      !element.hasAttribute("data-search-immediate"),
    );
  }

  function identity(input) {
    return (
      input.getAttribute("aria-label") ||
      input.getAttribute("placeholder") ||
      input.getAttribute("name") ||
      "search"
    );
  }

  function snapshot(input) {
    return {
      identity: identity(input),
      value: input.value,
      selectionStart:
        typeof input.selectionStart === "number"
          ? input.selectionStart
          : input.value.length,
      selectionEnd:
        typeof input.selectionEnd === "number"
          ? input.selectionEnd
          : input.value.length,
    };
  }

  function restoreInput(searchSnapshot) {
    var searches = Array.prototype.slice.call(
      document.querySelectorAll('input[type="search"]'),
    );
    var replacement = searches.find(function (candidate) {
      return identity(candidate) === searchSnapshot.identity;
    });
    if (!replacement) return;

    // Keep the exact text the user typed. The application may trim its internal
    // filter value, but spaces and letter casing should remain in the input.
    replacement.value = searchSnapshot.value;
    try {
      replacement.focus({ preventScroll: true });
    } catch (_error) {
      replacement.focus();
    }

    if (typeof replacement.setSelectionRange === "function") {
      var maximum = replacement.value.length;
      replacement.setSelectionRange(
        Math.min(searchSnapshot.selectionStart, maximum),
        Math.min(searchSnapshot.selectionEnd, maximum),
      );
    }
  }

  EventTarget.prototype.addEventListener = function addEventListener(
    type,
    listener,
    options,
  ) {
    if (type !== "input" || !isSearchInput(this) || !listener) {
      return nativeAddEventListener.call(this, type, listener, options);
    }

    var searchInput = this;
    var wrappedListener = function smoothSearchListener(event) {
      if (pendingSearch) clearTimeout(pendingSearch);

      pendingSearch = setTimeout(function () {
        pendingSearch = null;
        if (
          document.documentElement &&
          !document.documentElement.contains(searchInput)
        ) {
          return;
        }

        var searchSnapshot = snapshot(searchInput);
        if (typeof listener === "function") {
          listener.call(searchInput, event);
        } else {
          listener.handleEvent(event);
        }
        restoreInput(searchSnapshot);
      }, searchDelay);
    };

    return nativeAddEventListener.call(this, type, wrappedListener, options);
  };
})();
