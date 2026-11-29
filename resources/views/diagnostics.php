<!doctype html>
<html lang="en">

<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>AMS Diagnostics</title>
  <link rel="icon" type="image/png" href="images/demo-company-logo.png" />
  <style>
    :root {
      color-scheme: dark;
      font-family: Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: #081621;
      color: #e8f2f7
    }

    * {
      box-sizing: border-box
    }

    body {
      margin: 0;
      min-height: 100vh;
      background: #081621
    }

    .wrap {
      width: min(980px, calc(100% - 32px));
      margin: 40px auto
    }

    .head,
    .card {
      border: 1px solid rgba(255, 255, 255, .12);
      border-radius: 18px;
      background: #0e2634;
      box-shadow: 0 20px 60px rgba(0, 0, 0, .24)
    }

    .head {
      padding: 28px;
      margin-bottom: 18px
    }

    .head h1 {
      margin: 0 0 8px;
      font-size: clamp(1.7rem, 4vw, 2.5rem)
    }

    .head p {
      margin: 0;
      color: #acc2cd;
      line-height: 1.6
    }

    .summary {
      display: inline-flex;
      margin-top: 16px;
      padding: 7px 12px;
      border-radius: 999px;
      font-weight: 800;
      background: <?= $allPassed ? '#123f37' : '#53252a' ?>;
      color: <?= $allPassed ? '#9cf2d8' : '#ffb8bd' ?>
    }

    .card {
      overflow: hidden
    }

    .row {
      display: grid;
      grid-template-columns: minmax(190px, .75fr) minmax(0, 1.25fr);
      gap: 18px;
      padding: 16px 20px;
      border-top: 1px solid rgba(255, 255, 255, .08)
    }

    .row:first-child {
      border-top: 0
    }

    .name {
      display: flex;
      align-items: center;
      gap: 10px;
      font-weight: 750
    }

    .dot {
      width: 11px;
      height: 11px;
      border-radius: 50%;
      background: #ff6b73;
      box-shadow: 0 0 0 4px rgba(255, 107, 115, .12)
    }

    .ok .dot {
      background: #36d6a3;
      box-shadow: 0 0 0 4px rgba(54, 214, 163, .12)
    }

    .detail {
      color: #b7cad3;
      overflow-wrap: anywhere
    }

    .actions {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
      margin-top: 18px
    }

    .button {
      display: inline-block;
      padding: 11px 16px;
      border-radius: 10px;
      text-decoration: none;
      font-weight: 800;
      background: #04b4bc;
      color: #00181b
    }

    .button.secondary {
      background: transparent;
      color: #e8f2f7;
      border: 1px solid rgba(255, 255, 255, .2)
    }

    code {
      color: #fff
    }

    @media(max-width:680px) {
      .row {
        grid-template-columns: 1fr;
        gap: 6px
      }

      .wrap {
        margin: 20px auto
      }
    }
  </style>
</head>

<body>
  <main class="wrap">
    <section class="head">
      <h1>AMS installation diagnostics</h1>
      <p>Signed in as <?= e((string) ($user['name'] ?? $user['username'] ?? 'User')) ?>. This page checks the PHP extensions, MySQL connection, required tables, imported records, and application-state loader.</p>
      <span class="summary"><?= $allPassed ? 'All checks passed' : 'One or more checks need attention' ?></span>
      <div class="actions"><a class="button" href="app.php?page=dashboard#/dashboard">Return to AMS</a><a class="button secondary" href="diagnostics.php">Run checks again</a></div>
    </section>
    <section class="card" aria-label="Diagnostic results">
      <?php foreach ($checks as $check): ?>
        <div class="row <?= $check['ok'] ? 'ok' : 'failed' ?>">
          <div class="name"><span class="dot" aria-hidden="true"></span><?= e($check['name']) ?></div>
          <div class="detail"><?= e($check['detail']) ?></div>
        </div>
      <?php endforeach; ?>
    </section>
  </main>
</body>

</html>