(function enableHeaderClockSeconds() {
  "use strict";

  var timeFormatter = new Intl.DateTimeFormat("en-PH", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  function updateClock() {
    var clock = document.querySelector("[data-live-time] small");
    if (!clock) return;

    var now = new Date();
    clock.textContent = timeFormatter.format(now);
    clock.setAttribute("datetime", now.toISOString());
  }

  updateClock();
  setInterval(updateClock, 1000);
})();
