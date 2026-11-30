/**
 * Dashboard page.
 * Split from the original monolithic application bundle; load order is defined in app.php.
 */
function ux() {
  let database = S.snapshot(),
    referenceMap = (collection) =>
      new Map(
        (database[collection] || []).map((record) => [record.id, record.name]),
      ),
    statuses = referenceMap(`statuses`),
    categories = referenceMap(`categories`),
    departments = referenceMap(`departments`),
    assets = (database.assets || [])
      .filter((asset) => Number(asset.isDeleted) !== 1)
      .map((asset) => ({
        ...asset,
        status: statuses.get(asset.statusId) || `—`,
        category: categories.get(asset.categoryId) || `—`,
        department: departments.get(asset.departmentId) || `Unassigned`,
      })),
    activities = sortActivitiesNewestFirst(database.audits || []).slice(0, 6),
    attentionAssets = assets
      .filter((asset) => /maintenance|due/i.test(asset.status))
      .sort((first, second) => {
        let rank = (asset) => (/due/i.test(asset.status) ? 0 : 1),
          priority = rank(first) - rank(second);
        return (
          priority ||
          (Date.parse(first.nextPms || ``) || Number.MAX_SAFE_INTEGER) -
            (Date.parse(second.nextPms || ``) || Number.MAX_SAFE_INTEGER)
        );
      }),
    totalValue = assets.reduce(
      (total, asset) => total + Number(asset.value || 0),
      0,
    ),
    statusTotals = Object.entries(
      assets.reduce((totals, asset) => {
        totals[asset.status] = (totals[asset.status] || 0) + 1;
        return totals;
      }, {}),
    ).sort((first, second) => second[1] - first[1]),
    categoryTotals = Object.entries(
      assets.reduce((totals, asset) => {
        totals[asset.category] = (totals[asset.category] || 0) + 1;
        return totals;
      }, {}),
    ).sort((first, second) => second[1] - first[1]),
    largestCategory = Math.max(...categoryTotals.map(([, count]) => count), 1),
    canViewAssets = hasPermission(`assets.view`),
    canManageAssets = hasPermission(`assets.manage`),
    canViewReports = hasPermission(`reports.view`),
    canViewAudit = hasPermission(`audit.view`),
    headerActions = [
      canManageAssets
        ? `<button class="button primary" type="button" data-add-asset>${Ob(`plus`)} Add asset</button>`
        : ``,
      canViewReports
        ? `<a class="button secondary" href="#information">${Ob(`file-chart-column`)} Generate report</a>`
        : ``,
    ].join(``),
    quickActions = [
      canManageAssets
        ? `<button type="button" data-add-asset><span class="quick-action-icon">${Ob(`circle-plus`)}</span><span><strong>Register equipment</strong><small>Add a hospital-owned asset</small></span>${Ob(`chevron-right`, `quick-action-arrow`)}</button>`
        : ``,
      canViewAssets
        ? `<a href="#asset-list"><span class="quick-action-icon">${Ob(`boxes`)}</span><span><strong>Browse the registry</strong><small>Search all asset records</small></span>${Ob(`chevron-right`, `quick-action-arrow`)}</a>`
        : ``,
      canViewReports
        ? `<a href="#information"><span class="quick-action-icon">${Ob(`file-search`)}</span><span><strong>Build a report</strong><small>Filter current portfolio data</small></span>${Ob(`chevron-right`, `quick-action-arrow`)}</a>`
        : ``,
      canViewAudit
        ? `<a href="#audit-log"><span class="quick-action-icon">${Ob(`history`)}</span><span><strong>Review activity</strong><small>Inspect recent workspace changes</small></span>${Ob(`chevron-right`, `quick-action-arrow`)}</a>`
        : ``,
    ].join(``),
    attentionRows = attentionAssets
      .slice(0, 5)
      .map((asset) => {
        let content = `<span class="attention-record"><strong>${$(asset.equipment)}</strong><small>${$(asset.assetId)} · ${$(asset.department)}</small></span><span class="attention-due">${Ib(asset.status)}<small>Next PMS ${Eb(asset.nextPms)}</small></span>${canViewAssets ? Ob(`chevron-right`) : ``}`;
        return `<li>${canViewAssets ? `<a href="#asset-details?id=${encodeURIComponent(asset.id)}">${content}</a>` : `<div>${content}</div>`}</li>`;
      })
      .join(``),
    distributionRows = categoryTotals
      .map(
        ([category, count]) =>
          `<div class="bar-row" role="listitem"><div><span>${$(category)}</span><strong>${count}</strong></div><div class="bar-track" aria-hidden="true"><span style="--bar-width:${Math.round((count / largestCategory) * 100)}%"></span></div></div>`,
      )
      .join(``),
    statusRows = statusTotals
      .map(
        ([status, count]) =>
          `<div><span>${Ib(status)}</span><strong>${count}</strong></div>`,
      )
      .join(``),
    activityRows = activities
      .map((activity) => {
        let icon =
          activity.action === `DELETED`
            ? `trash-2`
            : activity.action === `CREATED`
              ? `plus`
              : `activity`;
        return `<li class="activity-item"><span class="activity-icon">${Ob(icon)}</span><div><strong>${$(activity.description)}</strong><span>${$(activity.module)} · ${$(activity.user)}</span></div><time datetime="${$(activity.timestamp || ``)}">${Eb(activity.timestamp, !0)}</time></li>`;
      })
      .join(``),
    layoutClasses = `dashboard-layout${quickActions ? `` : ` dashboard-no-quick`}${canViewAudit ? `` : ` dashboard-no-activity`}`;

  document.querySelector(`#app-main`).innerHTML = `${ax(
    `Operations overview`,
    `Monitor portfolio health, maintenance priorities, and recent workspace activity.`,
    headerActions,
  )}
    <section class="${layoutClasses}" aria-label="Operations dashboard">
      <section class="stats-grid" aria-label="Portfolio key performance indicators">
        ${lx(`Total assets`, String(assets.length), `Across the live asset registry`, `boxes`)}
        ${lx(`Needs attention`, String(attentionAssets.length), `Maintenance or PMS due soon`, `triangle-alert`, `amber`)}
        ${lx(`Portfolio value`, Tb(totalValue), `Recorded purchase prices`, `coins`, `teal`)}
        ${lx(`Departments covered`, String(new Set(assets.map((asset) => asset.departmentId).filter(Boolean)).size), `With assigned equipment`, `building-2`, `purple`)}
      </section>

      <div class="dashboard-column dashboard-priority">
        <article class="panel attention-panel">
          <div class="panel-header"><div><p class="eyebrow">PRIORITY QUEUE</p><h2>Needs attention</h2><p>Maintenance and PMS items to review first.</p></div><span class="attention-count" aria-label="${attentionAssets.length} assets need attention">${attentionAssets.length}</span></div>
          <div class="attention-summary"><span>${Ob(`triangle-alert`)}</span><div><strong>${attentionAssets.length ? `${attentionAssets.length} asset${attentionAssets.length === 1 ? `` : `s`} require review` : `Portfolio is on track`}</strong><p>${attentionAssets.length ? `${attentionAssets.filter((asset) => /due/i.test(asset.status)).length} due soon · ${attentionAssets.filter((asset) => /maintenance/i.test(asset.status)).length} in maintenance` : `No maintenance or due-soon assets are currently recorded.`}</p></div></div>
          ${attentionRows ? `<ul class="attention-list">${attentionRows}</ul>` : Lb(`No assets need attention`, `Maintenance and due-soon records will appear here.`, `circle-check`)}
          ${canViewAssets && attentionRows ? `<footer class="panel-footer-link"><a href="#asset-list">Open asset registry ${Ob(`arrow-right`)}</a></footer>` : ``}
        </article>

        ${
          quickActions
            ? `<article class="panel quick-panel"><div class="panel-header"><div><p class="eyebrow">QUICK ACTIONS</p><h2>Common tasks</h2><p>Go directly to frequent workflows.</p></div></div><div class="quick-actions">${quickActions}</div></article>`
            : ``
        }
      </div>

      <div class="dashboard-column dashboard-portfolio">
        <article class="panel distribution-panel">
          <div class="panel-header"><div><p class="eyebrow">PORTFOLIO MIX</p><h2>Asset distribution</h2><p>${assets.length} assets across ${categoryTotals.length} categor${categoryTotals.length === 1 ? `y` : `ies`}.</p></div><span class="panel-icon">${Ob(`chart-no-axes-column-increasing`)}</span></div>
          ${distributionRows ? `<div class="bar-chart" role="list" aria-label="Asset totals by category">${distributionRows}</div>` : Lb(`No distribution data`, `Asset categories will appear after records are added.`, `chart-pie`)}
          ${statusRows ? `<div class="status-strip" aria-label="Asset totals by status">${statusRows}</div>` : ``}
        </article>

        ${
          canViewAudit
            ? `<article class="panel activity-panel"><div class="panel-header"><div><p class="eyebrow">RECENT ACTIVITY</p><h2>Workspace audit trail</h2><p>The six latest recorded changes.</p></div><a href="#audit-log">Open audit log ${Ob(`arrow-right`)}</a></div>${activityRows ? `<ol class="activity-list">${activityRows}</ol>` : Lb(`No recent activity`, `Recorded workspace changes will appear here.`, `history`)}</article>`
            : ``
        }
      </div>
    </section>`;

  document
    .querySelectorAll(`[data-add-asset]`)
    .forEach((button) =>
      button.addEventListener(`click`, () => openAssetCreateWorkflow()),
    );
}
