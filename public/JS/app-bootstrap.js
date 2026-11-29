/**
 * Route map, on-demand feature loading, and application bootstrap.
 * Core shell modules load up front; route modules retain their classic-script order.
 */
var featureScriptGroups = {
    reference: [`JS/search-focus.js`, `JS/app-reference-data.js`],
    assets: [
      `JS/search-focus.js`,
      `JS/app-reference-data.js`,
      `JS/app-export-loader.js`,
      `JS/app-barcode-export.js`,
      `JS/app-assets.js`,
      `JS/app-documents.js`,
      `JS/app-barcode-scanner.js`,
      `JS/app-reports.js`,
    ],
    reports: [
      `JS/search-focus.js`,
      `JS/app-reference-data.js`,
      `JS/app-export-loader.js`,
      `JS/app-reports.js`,
    ],
    users: [`JS/app-user-rights.js`],
  },
  featureStyleGroups = {
    assets: [`CSS/record-workflows.css`],
    reports: [`CSS/record-workflows.css`],
    users: [`CSS/record-workflows.css`],
  },
  featureScriptPromises = new Map(),
  featureStylePromises = new Map(),
  featureGroupPromises = new Map();

function loadFeatureScript(source) {
  if (featureScriptPromises.has(source))
    return featureScriptPromises.get(source);
  let promise = new Promise((resolve, reject) => {
    let existing = document.querySelector(
      `script[data-feature-source="${source}"]`,
    );
    if (existing?.dataset.loaded === `true`) {
      resolve();
      return;
    }
    let script = existing || document.createElement(`script`);
    script.src = `${source}${source.includes(`?`) ? `&` : `?`}v=${encodeURIComponent(window.__AMS_ASSET_VERSION__ || `1`)}`;
    script.dataset.featureSource = source;
    script.addEventListener(
      `load`,
      () => {
        script.dataset.loaded = `true`;
        resolve();
      },
      { once: !0 },
    );
    script.addEventListener(
      `error`,
      () => reject(Error(`Could not load ${source}.`)),
      { once: !0 },
    );
    if (!existing) document.head.append(script);
  });
  featureScriptPromises.set(source, promise);
  return promise;
}

function loadFeatureStyle(source) {
  if (featureStylePromises.has(source)) return featureStylePromises.get(source);
  let promise = new Promise((resolve, reject) => {
    let existing = document.querySelector(
      `link[data-feature-style="${source}"]`,
    );
    if (existing?.dataset.loaded === `true`) {
      resolve();
      return;
    }
    let link = existing || document.createElement(`link`);
    link.rel = `stylesheet`;
    link.href = `${source}${source.includes(`?`) ? `&` : `?`}v=${encodeURIComponent(window.__AMS_ASSET_VERSION__ || `1`)}`;
    link.dataset.featureStyle = source;
    link.addEventListener(
      `load`,
      () => {
        link.dataset.loaded = `true`;
        resolve();
      },
      { once: !0 },
    );
    link.addEventListener(
      `error`,
      () => reject(Error(`Could not load ${source}.`)),
      { once: !0 },
    );
    if (!existing) document.head.append(link);
  });
  featureStylePromises.set(source, promise);
  return promise;
}

function loadFeatureGroup(name) {
  if (featureGroupPromises.has(name)) return featureGroupPromises.get(name);
  let promise = Promise.all(
    (featureStyleGroups[name] || []).map(loadFeatureStyle),
  ).then(() =>
    (featureScriptGroups[name] || []).reduce(
      (chain, source) => chain.then(() => loadFeatureScript(source)),
      Promise.resolve(),
    ),
  );
  featureGroupPromises.set(name, promise);
  return promise;
}

function renderFeatureLoading() {
  let main = document.querySelector(`#app-main`);
  main.innerHTML = `<section class="panel loading-skeleton feature-loading" aria-live="polite" aria-busy="true"><span></span><span></span><span></span><p>Loading workspace tools…</p></section>`;
}

function renderFeatureError(error) {
  let main = document.querySelector(`#app-main`);
  main.innerHTML = `<section class="panel feature-load-error" role="alert">${Lb(
    `This workspace tool could not load`,
    error?.message || `Refresh the page and try again.`,
    `triangle-alert`,
  )}<button class="button primary" type="button" data-feature-retry>Try again</button></section>`;
  main
    .querySelector(`[data-feature-retry]`)
    ?.addEventListener(`click`, () => location.reload());
}

function routeWithFeature(feature, rendererFactory) {
  return (params) => {
    if (featureGroupPromises.get(feature)?.loaded) {
      rendererFactory()(params);
      return;
    }
    renderFeatureLoading();
    loadFeatureGroup(feature)
      .then(() => {
        featureGroupPromises.get(feature).loaded = !0;
        if (Kb().name === location.hash.replace(/^#\/?/, ``).split(`?`)[0])
          ox();
      })
      .catch(renderFeatureError);
  };
}

function openAssetCreateWorkflow() {
  loadFeatureGroup(`assets`)
    .then(() => {
      featureGroupPromises.get(`assets`).loaded = !0;
      _x();
    })
    .catch(renderFeatureError);
}

var jx = {
  dashboard: ux,
  "asset-lookup": routeWithFeature(`assets`, () => renderAssetLookupPage),
  "asset-list": routeWithFeature(`assets`, () => renderAssetList),
  "rental-list": routeWithFeature(
    `assets`,
    () => () => renderAgreementList(`rental`, `Rental List`),
  ),
  "tie-up-list": routeWithFeature(
    `assets`,
    () => () => renderAgreementList(`tieups`, `Tie-up List`),
  ),
  "asset-details": routeWithFeature(`assets`, () => renderAssetDetails),
  "asset-history": routeWithFeature(`assets`, () => renderAssetHistory),
  barcode: routeWithFeature(`assets`, () => renderAssetBarcode),
  "audit-log": () => qb(`general-history`, !0),
  "general-history": routeWithFeature(
    `reports`,
    () => () => renderAuditLog(`general`),
  ),
  "audit-asset-history": routeWithFeature(
    `reports`,
    () => () => renderAuditLog(`asset`),
  ),
  "rental-history": routeWithFeature(
    `reports`,
    () => () => renderAuditLog(`rental`),
  ),
  "tie-up-history": routeWithFeature(
    `reports`,
    () => () => renderAuditLog(`tieup`),
  ),
  "user-rights": routeWithFeature(`users`, () => renderUserRights),
  information: routeWithFeature(`reports`, () => Dx),
  "other-reports": routeWithFeature(`reports`, () => renderPortfolioReport),
  profile: routeWithFeature(`users`, () => renderProfile),
  "equipment-details": routeWithFeature(
    `assets`,
    () => (params) => xx(params, !1),
  ),
  "equipment-history": routeWithFeature(
    `assets`,
    () => (params) => xx(params, !0),
  ),
  "database-setup": () => qb(`asset-status`, !0),
  "master-file": () => qb(`asset-list`, !0),
  "asset-reports": () => qb(`information`, !0),
};

[
  `asset-status`,
  `category`,
  `pms-provider`,
  `risk-code`,
  `manufacturer`,
  `supplier`,
  `department`,
  `ecri`,
].forEach((route) => {
  jx[route] = routeWithFeature(`reference`, () => () => fx(dx[route]));
});

function renderDatabaseBootstrapWarning(message) {
  let main = document.querySelector(`#app-main`);
  if (!main || !message) return;
  main.insertAdjacentHTML(
    `afterbegin`,
    `<section class="panel feature-load-error database-bootstrap-warning" role="alert" style="margin-bottom:1rem"><div><strong>Database startup problem</strong><p>${$(message)}</p></div><div class="page-actions"><a class="button primary" href="diagnostics.php">Open diagnostics</a><button class="button secondary" type="button" data-retry-bootstrap>Retry</button></div></section>`,
  );
  main
    .querySelector(`[data-retry-bootstrap]`)
    ?.addEventListener(`click`, () => location.reload());
}

function renderFatalStartupError(error) {
  console.error(`AMS application startup failed`, error);
  document.body.innerHTML = `<main style="min-height:100vh;display:grid;place-items:center;padding:24px;background:#081621;color:#e8f2f7;font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif"><section role="alert" style="width:min(620px,100%);padding:28px;border:1px solid rgba(255,255,255,.14);border-radius:18px;background:#0e2634;box-shadow:0 24px 70px rgba(0,0,0,.34)"><strong style="display:block;font-size:1.2rem">The AMS interface could not start</strong><p style="line-height:1.6;color:#b8ccd6">${$(error?.message || `An unexpected JavaScript error stopped the application shell.`)}</p><p style="line-height:1.6;color:#b8ccd6">Open <code style="color:#fff">diagnostics.php</code>, then check the browser Console and <code style="color:#fff">C:/xampp/apache/logs/error.log</code>.</p><div style="display:flex;gap:10px;flex-wrap:wrap"><a href="diagnostics.php" style="display:inline-block;padding:10px 16px;border-radius:10px;background:#04b4bc;color:#001820;text-decoration:none;font-weight:700">Open diagnostics</a><button type="button" onclick="location.reload()" style="padding:10px 16px;border:1px solid rgba(255,255,255,.2);border-radius:10px;background:transparent;color:#fff;font-weight:700;cursor:pointer">Retry</button></div></section></main>`;
}

try {
  if (!E()) {
    location.replace(`index.php?reason=session`);
  } else {
    let initialPmsWarnings = refreshPmsNotifications({ notify: !1 });
    Wb();
    Xb();
    ox();
    initializeNotificationCenter();
    S.subscribe(handleNotificationStateChange);
    announcePmsWarnings(initialPmsWarnings);
    if (window.__AMS_BOOTSTRAP_ERROR__) {
      renderDatabaseBootstrapWarning(window.__AMS_BOOTSTRAP_ERROR__);
    }
  }
} catch (error) {
  renderFatalStartupError(error);
}
