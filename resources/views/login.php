<!doctype html>
<html lang="en">

<head>
  <meta name="csrf-token" content="<?= htmlspecialchars($csrfToken, ENT_QUOTES, 'UTF-8') ?>" />
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta
    name="description"
    content="Asset Management System for <?= e(config('ams.company', 'Demo Company')) ?>" />
  <meta name="color-scheme" content="light dark" />
  <meta
    name="theme-color"
    content="#f3f8fb"
    media="(prefers-color-scheme: light)" />
  <meta
    name="theme-color"
    content="#081621"
    media="(prefers-color-scheme: dark)" />
  <title>Sign in · <?= e(config('ams.company', 'Demo Company')) ?></title>
  <link rel="icon" type="image/png" href="images/demo-company-logo.png" />
  <link rel="stylesheet" href="CSS/foundation.css?v=20260806-animated-toasts-1" />
  <link rel="stylesheet" href="CSS/login.css?v=20261130-company-logo" />
  <link rel="stylesheet" href="CSS/responsive.css?v=20260806-animated-toasts-1" />
  <link rel="stylesheet" href="CSS/motion.css?v=20260806-animated-toasts-1" />
</head>

<body class="login-page">
  <main class="login-shell">
    <section class="login-story" aria-labelledby="login-story-title">
      <div class="login-story-pattern" aria-hidden="true"></div>
      <header class="login-brand">
        <img class="login-brand-logo" src="images/demo-company-logo.png" width="52" height="52" alt="" />
        <div>
          <strong><?= e(config('ams.company', 'Demo Company')) ?></strong><span>Asset Management System</span>
        </div>
      </header>
      <div class="login-copy">
        <span class="login-kicker">Demo Equipment Operations</span>
        <h2 id="login-story-title">
          Every asset accounted for. Every team in sync.
        </h2>
        <p>
          Track equipment, preventive maintenance, documents, barcodes, and
          audit history from one focused workspace.
        </p>
        <div class="login-features">
          <div>
            <i data-lucide="scan-barcode"></i><span><strong>Fast identification</strong><small>Scannable asset labels</small></span>
          </div>
          <div>
            <i data-lucide="shield-check"></i><span><strong>Traceable activity</strong><small>Equipment audit history</small></span>
          </div>
          <div>
            <i data-lucide="chart-no-axes-combined"></i><span><strong>Operational clarity</strong><small>Live reports and summaries</small></span>
          </div>
        </div>
      </div>
      <footer>
        <span aria-hidden="true"></span>
        <?= e(config('ams.company', 'Demo Company')) ?> · AMS
      </footer>
    </section>
    <section class="login-form-side" aria-labelledby="login-title">
      <button
        type="button"
        class="icon-button login-theme"
        data-theme-toggle
        aria-label="Switch color theme">
        <i data-lucide="moon"></i>
      </button>
      <div class="login-form-wrap">
        <div class="mobile-login-brand"><img class="login-brand-logo" src="images/demo-company-logo.png" width="40" height="40" alt="" /><strong><?= e(config('ams.company', 'Demo Company')) ?></strong></div>
        <header class="login-form-heading">
          <span class="demo-banner"><i data-lucide="shield-check"></i> Authorized staff access</span>
          <h1 id="login-title">Welcome back</h1>
          <p>Sign in with your assigned AMS account.</p>
        </header>
        <form id="login-form" method="post" novalidate>
          <label class="field"><span>Username</span>
            <div class="input-icon">
              <i data-lucide="user"></i><input
                id="login-username"
                name="username"
                autocomplete="username"
                placeholder="Enter your username"
                value="<?= e($loginUsername) ?>"
                required />
            </div>
          </label><label class="field"><span>Password</span>
            <div class="input-icon password-input">
              <i data-lucide="lock-keyhole"></i><input
                id="login-password"
                name="password"
                type="password"
                autocomplete="current-password"
                placeholder="Enter your password"
                value="<?= e($loginPassword) ?>"
                required /><button
                type="button"
                class="password-toggle"
                data-password-toggle
                aria-controls="login-password"
                aria-pressed="false">
                Show
              </button>
            </div>
          </label>
          <div class="login-options">
            <label><input type="checkbox" name="remember" checked /> Remember me
              on this device</label><button type="button" class="text-button" data-forgot>
              Need help?
            </button>
          </div>
          <div
            class="login-message"
            data-login-message
            role="status"
            aria-live="polite"></div>
          <button type="submit" class="button primary login-submit">
            Sign in to AMS
          </button>
        </form>
        <p class="login-privacy">
          <i data-lucide="lock-keyhole"></i> For authorized hospital personnel.
        </p>
      </div>
    </section>
  </main>
  <dialog
    class="login-success-dialog"
    data-login-success
    aria-labelledby="login-success-title">
    <div class="login-success-icon" aria-hidden="true">✓</div>
    <div>
      <span>ACCESS GRANTED</span>
      <h2 id="login-success-title">Sign-in successful</h2>
      <p>
        Welcome, <strong data-login-success-name>user</strong>. Your workspace
        is ready.
      </p>
    </div>
  </dialog>
  <script defer src="JS/schema-compat.js?v=20260806-animated-toasts-1"></script>
  <script defer src="JS/audit-policy.js?v=20260806-animated-toasts-1"></script>
  <script defer src="JS/icon-runtime.js?v=20260806-animated-toasts-1"></script>
  <script defer src="JS/theme-icon.js?v=20260806-animated-toasts-1"></script>
  <script>
    window.__AMS_API_BASE__ = "api";
    window.__AMS_CSRF_TOKEN__ = document.querySelector('meta[name=csrf-token]').content;
  </script>
  <script defer src="JS/login.js?v=20260806-animated-toasts-1"></script>
</body>

</html>
