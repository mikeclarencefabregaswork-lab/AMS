(function () {
  var u = [
      [`path`, { d: `M12 16v5` }],
      [`path`, { d: `M16 14.639V21` }],
      [`path`, { d: `M20 10.656V21` }],
      [
        `path`,
        {
          d: `m22 3-8.646 8.646a.5.5 0 0 1-.708 0L9.354 8.354a.5.5 0 0 0-.707 0L2 15`,
        },
      ],
      [`path`, { d: `M4 18.463V21` }],
      [`path`, { d: `M8 14.656V21` }],
    ],
    d = [
      [
        `path`,
        {
          d: `M14 2v6a2 2 0 0 0 .245.96l5.51 10.08A2 2 0 0 1 18 22H6a2 2 0 0 1-1.755-2.96l5.51-10.08A2 2 0 0 0 10 8V2`,
        },
      ],
      [`path`, { d: `M6.453 15h11.094` }],
      [`path`, { d: `M8.5 2h7` }],
    ],
    f = [
      [`path`, { d: `M10 16h.01` }],
      [
        `path`,
        {
          d: `M2.212 11.577a2 2 0 0 0-.212.896V18a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5.527a2 2 0 0 0-.212-.896L18.55 5.11A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z`,
        },
      ],
      [`path`, { d: `M21.946 12.013H2.054` }],
      [`path`, { d: `M6 16h.01` }],
    ],
    p = [
      [`circle`, { cx: `12`, cy: `16`, r: `1` }],
      [`rect`, { x: `3`, y: `10`, width: `18`, height: `12`, rx: `2` }],
      [`path`, { d: `M7 10V7a5 5 0 0 1 10 0v3` }],
    ],
    m = [
      [
        `path`,
        {
          d: `M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401`,
        },
      ],
    ],
    h = [
      [`path`, { d: `M3 7V5a2 2 0 0 1 2-2h2` }],
      [`path`, { d: `M17 3h2a2 2 0 0 1 2 2v2` }],
      [`path`, { d: `M21 17v2a2 2 0 0 1-2 2h-2` }],
      [`path`, { d: `M7 21H5a2 2 0 0 1-2-2v-2` }],
      [`path`, { d: `M8 7v10` }],
      [`path`, { d: `M12 7v10` }],
      [`path`, { d: `M17 7v10` }],
    ],
    g = [
      [
        `path`,
        {
          d: `M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z`,
        },
      ],
      [`path`, { d: `m9 12 2 2 4-4` }],
    ],
    _ = [
      [`path`, { d: `M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2` }],
      [`circle`, { cx: `12`, cy: `7`, r: `4` }],
    ];
  const themeStorageKey = `amsColorTheme`;
  function applyTheme(
    selected = localStorage.getItem(themeStorageKey) ||
      (matchMedia(`(prefers-color-scheme: dark)`).matches ? `dark` : `light`),
  ) {
    document.documentElement.dataset.theme = selected;
    document.documentElement.style.colorScheme = selected;
    const toggle = document.querySelector(`[data-theme-toggle]`);
    if (toggle) {
      toggle.setAttribute(`aria-pressed`, String(selected === `dark`));
      toggle.setAttribute(
        `aria-label`,
        selected === `dark` ? `Switch to light mode` : `Switch to night mode`,
      );
    }
  }

  applyTheme();

  function setLoginMessage(element, text, type = `info`) {
    if (!element) return;
    element.textContent = text;
    element.className = `login-message ${type}`;
    element.setAttribute(`role`, type === `error` ? `alert` : `status`);
    element.setAttribute(
      `aria-live`,
      type === `error` ? `assertive` : `polite`,
    );
    element.classList.remove(`login-message-animated`);
    void element.offsetWidth;
    element.classList.add(`login-message-animated`);
  }
  AMSIconRuntime.createIcons({
    icons: {
      ChartNoAxesCombined: u,
      FlaskConical: d,
      HardDrive: f,
      LockKeyhole: p,
      Moon: m,
      ScanBarcode: h,
      ShieldCheck: g,
      User: _,
    },
    attrs: { "aria-hidden": `true` },
  });

  document
    .querySelector(`[data-theme-toggle]`)
    ?.addEventListener(`click`, () => {
      const selected =
        document.documentElement.dataset.theme === `dark` ? `light` : `dark`;
      localStorage.setItem(themeStorageKey, selected);
      applyTheme(selected);
    });

  document
    .querySelector(`[data-password-toggle]`)
    ?.addEventListener(`click`, (event) => {
      const input = document.querySelector(`#login-password`);
      const show = input.type === `password`;
      input.type = show ? `text` : `password`;
      event.currentTarget.textContent = show ? `Hide` : `Show`;
      event.currentTarget.setAttribute(`aria-pressed`, String(show));
      event.currentTarget.setAttribute(
        `aria-label`,
        show ? `Hide password` : `Show password`,
      );
      input.focus();
    });

  document.querySelector(`[data-forgot]`)?.addEventListener(`click`, () => {
    const message = document.querySelector(`[data-login-message]`);
    setLoginMessage(
      message,
      `Use your AMS administrator credentials, or ask your system administrator to reset your account.`,
      `info`,
    );
  });

  document
    .querySelector(`#login-form`)
    ?.addEventListener(`submit`, async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const message = document.querySelector(`[data-login-message]`);
      if (!form.reportValidity()) return;
      const button = form.querySelector(`button[type=submit]`);
      button.disabled = true;
      button.innerHTML = `<span class="spinner"></span> Opening workspace…`;
      try {
        const formData = new FormData(form);
        const response = await fetch(
          `${window.__AMS_API_BASE__ || `api`}/auth.php`,
          {
            method: `POST`,
            credentials: `same-origin`,
            headers: {
              "Content-Type": `application/json`,
              "X-CSRF-Token": window.__AMS_CSRF_TOKEN__ || ``,
            },
            body: JSON.stringify({
              action: `login`,
              username: formData.get(`username`),
              password: formData.get(`password`),
              remember: formData.get(`remember`) === `on`,
            }),
          },
        );
        const result = await response.json().catch(() => ({}));
        if (!response.ok || !result.ok) {
          throw Error(result.error || `Sign-in failed.`);
        }
        window.__AMS_CSRF_TOKEN__ = result.csrfToken;
        const dialog = document.querySelector(`[data-login-success]`);
        dialog.querySelector(`[data-login-success-name]`).textContent =
          result.user?.name || `user`;
        setLoginMessage(
          message,
          `Credentials verified. Opening your workspace…`,
          `success`,
        );
        dialog.addEventListener(
          `cancel`,
          (cancelEvent) => cancelEvent.preventDefault(),
          {
            once: true,
          },
        );
        dialog.showModal();
        setTimeout(() => location.replace(`app.php?page=dashboard`), 500);
      } catch (error) {
        setLoginMessage(message, error.message, `error`);
        button.disabled = false;
        button.textContent = `Sign in to AMS`;
      }
    });
})();
