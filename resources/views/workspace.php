<!doctype html>
<html lang="en">

<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta
    name="description"
    content="<?= e(config('ams.company', 'Demo Company')) ?> Asset Management System" />
  <meta name="color-scheme" content="light dark" />
  <meta name="theme-color" content="#f3f8fb" media="(prefers-color-scheme: light)" />
  <meta name="theme-color" content="#081621" media="(prefers-color-scheme: dark)" />
  <title>Dashboard · AMS</title>
  <link rel="icon" type="image/png" href="images/demo-company-logo.png" />
  <!-- The script-rendered shell preloads its ordered cascade without blocking the empty document. -->
  <link
    rel="preload"
    href="CSS/foundation.css?v=20261130-edit-forms"
    as="style"
    onload="this.onload=null;this.rel='stylesheet'" />
  <link
    rel="preload"
    href="CSS/app-shell.css?v=20261130-workspace-footer"
    as="style"
    onload="this.onload=null;this.rel='stylesheet'" />
  <link
    rel="preload"
    href="CSS/dashboard.css?v=20261130-dashboard-columns"
    as="style"
    onload="this.onload=null;this.rel='stylesheet'" />
  <link
    rel="preload"
    href="CSS/data-views.css?v=20260811-history-spacing-2"
    as="style"
    onload="this.onload=null;this.rel='stylesheet'" />
  <link data-feature-style="CSS/record-workflows.css" />
  <link
    rel="stylesheet"
    href="CSS/overlays.css?v=20260807-department-warecode-1"
    media="print"
    onload="this.media='all'" />
  <link
    rel="preload"
    href="CSS/responsive.css?v=20260807-department-warecode-1"
    as="style"
    onload="this.onload=null;this.rel='stylesheet'" />
  <link
    rel="stylesheet"
    href="CSS/motion.css?v=20261130-sidebar-navigation"
    media="print"
    onload="this.media='all'" />
</head>

<body>
  <div id="ams-startup-screen" style="min-height:100vh;display:grid;place-items:center;padding:24px;background:#081621;color:#e8f2f7;font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif">
    <div style="width:min(560px,100%);padding:28px;border:1px solid rgba(255,255,255,.12);border-radius:18px;background:rgba(14,38,52,.88);box-shadow:0 24px 70px rgba(0,0,0,.32)">
      <strong style="display:block;font-size:1.05rem">Loading Asset Management System…</strong>
      <span style="display:block;margin-top:8px;color:#a9c1cd">Opening your equipment workspace.</span>
    </div>
  </div>
  <noscript>This application requires JavaScript for its interface. Persistent data is stored in MySQL.</noscript>
  <script>
    window.__AMS_API_BASE__ = "api";
    window.__AMS_ASSET_VERSION__ = "20261205-workspace-authorization";
    window.__AMS_COMPANY__ = <?= json_encode(config('ams.company', 'Demo Company'), JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) ?>;
    window.__AMS_CSRF_TOKEN__ = <?= json_encode(ams_csrf_token(), JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) ?>;
    window.__AMS_SESSION__ = <?= $userJson ?>;
    window.__AMS_REVISIONS__ = <?= $revisionsJson ?>;
    window.__AMS_BOOTSTRAP__ = <?= $bootstrapJson ?: 'null' ?>;
    window.__AMS_BOOTSTRAP_ERROR__ = <?= $errorJson ?>;
    window.__AMS_INITIAL_ROUTE__ = <?= json_encode($initialRoute) ?>;
    if (window.__AMS_INITIAL_ROUTE__ && !location.hash) location.hash = window.__AMS_INITIAL_ROUTE__;
  </script>
  <script defer src="JS/schema-compat.js?v=20260807-department-warecode-1"></script>
  <script defer src="JS/audit-policy.js?v=20260807-department-warecode-1"></script>
  <script defer src="JS/icon-runtime.js?v=20260807-department-warecode-1"></script>
  <script defer src="JS/theme-icon.js?v=20260807-department-warecode-1"></script>
  <script defer src="JS/app-core.js?v=20261205-workspace-authorization"></script>
  <script defer src="JS/app-icons.js?v=20260807-department-warecode-1"></script>
  <script defer src="JS/app-pagination.js?v=20260807-department-warecode-1"></script>
  <script defer src="JS/app-ui.js?v=20261205-workspace-authorization"></script>
  <script defer src="JS/app-dashboard.js?v=20261130-dashboard-columns"></script>
  <script defer src="JS/app-bootstrap.js?v=20260807-department-warecode-1"></script>
  <script defer src="JS/header-clock.js?v=20260807-department-warecode-1"></script>
</body>

</html>
