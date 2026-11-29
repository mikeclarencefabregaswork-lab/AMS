/**
 * Audit log and report pages.
 * Split from the original monolithic application bundle; load order is defined in app.php.
 */
function Tx(e, t, n) {
  let modal = Mb({
    title: `Export ${e}`,
    description: `${n.length} filtered record${n.length === 1 ? `` : `s`} will be included.`,
    content: `<div class="export-workflow"><div class="workflow-notice">${Ob(`download`)}<div><strong>Choose an output format</strong><p>The export engine loads only after you choose a format. The complete filtered result and record order are preserved; pagination only changes the preview page.</p></div></div><div class="export-options"><button type="button" data-format="xlsx">${Ob(`sheet`)}<span><strong>Excel workbook</strong><small>Editable .xlsx spreadsheet</small></span>${Ob(`chevron-right`)}</button><button type="button" data-format="pdf">${Ob(`file-text`)}<span><strong>PDF document</strong><small>Print-ready tabular report</small></span>${Ob(`chevron-right`)}</button></div><p class="export-tool-status" role="status" aria-live="polite" data-export-status>Export tools will load when needed.</p></div>`,
    onConfirm: null,
    cancelText: `Close`,
  });
  modal.querySelectorAll(`[data-format]`).forEach((r) =>
    r.addEventListener(`click`, async () => {
      let status = modal.querySelector(`[data-export-status]`),
        buttons = [...modal.querySelectorAll(`[data-format]`)];
      try {
        (buttons.forEach((button) => (button.disabled = !0)),
          r.setAttribute(`aria-busy`, `true`),
          r.classList.add(`loading`),
          (status.textContent = `Loading the ${r.dataset.format === `xlsx` ? `Excel` : `PDF`} tools and preparing ${n.length} record${n.length === 1 ? `` : `s`}…`),
          r.dataset.format === `xlsx`
            ? await exportRecordsToExcel(e, t, n)
            : await exportRecordsToPdf(e, t, n),
          (status.textContent = `Export created successfully.`),
          kb(
            `${r.dataset.format === `xlsx` ? `Excel` : `PDF`} export created.`,
          ));
      } catch (e) {
        status.textContent =
          e.message || `The export could not be created. Try again.`;
        kb(e.message, `error`);
      } finally {
        (buttons.forEach((button) => (button.disabled = !1)),
          r.removeAttribute(`aria-busy`),
          r.classList.remove(`loading`));
      }
    }),
  );
}
function renderAuditLog(source = `general`) {
  let main = document.querySelector(`#app-main`),
    searchTerm = ``,
    pagination = AMSTablePagination.createState(`audit-${source}-history`),
    currentRows = [],
    requestVersion = 0,
    sourceConfigs = {
      general: {
        title: `General History`,
        description: `Add, update, and delete activity stored in the general audit log.`,
        emptyTitle: `No general history found`,
        tableLabel: `General add, update, and delete history`,
        searchPlaceholder: `Search general history`,
        columns: [
          [`Timestamp`, `timestamp`],
          [`Action`, `action`],
          [`Module`, `module`],
          [`Record ID`, `recordId`],
          [`Description`, `notes`, `history-notes-cell primary-cell`],
          [`Department`, `department`],
          [`User`, `user`],
        ],
        exportHeaders: [
          `Timestamp`,
          `Action`,
          `Module`,
          `Record ID`,
          `Description`,
          `Department`,
          `User`,
        ],
      },
      asset: {
        title: `Asset History`,
        description: `Asset history entries stored in asset_history.`,
        emptyTitle: `No asset history found`,
        tableLabel: `Asset history entries`,
        searchPlaceholder: `Search asset history`,
        columns: [
          [`Post Date`, `timestamp`],
          [`Asset ID`, `assetId`],
          [`Service Date`, `serviceDate`],
          [`Type`, `serviceType`],
          [`Notes/Comments`, `notes`, `history-notes-cell primary-cell`],
          [`Department`, `department`],
          [`Username`, `user`],
        ],
        exportHeaders: [
          `Post Date`,
          `Asset ID`,
          `Service Date`,
          `Type`,
          `Notes/Comments`,
          `Biomed Ref`,
          `Document Ref`,
          `Department`,
          `Asset Custodian`,
          `Username`,
          `Labor Cost`,
          `Part Cost`,
        ],
      },
      rental: {
        title: `Rental History`,
        description: `Rental history entries stored in rental_history.`,
        emptyTitle: `No rental history found`,
        tableLabel: `Rental history entries`,
        searchPlaceholder: `Search rental history`,
        columns: [
          [`Post Date`, `timestamp`],
          [`Report No.`, `reportNumber`],
          [`Equipment`, `equipmentName`],
          [`Serial Number`, `serialNumber`],
          [`Department`, `department`],
          [`Service Date`, `serviceDate`],
          [`Type`, `serviceType`],
          [`Particulars`, `notes`, `history-notes-cell primary-cell`],
          [`Username`, `user`],
        ],
        exportHeaders: [
          `Post Date`,
          `Report No.`,
          `Equipment`,
          `Serial Number`,
          `Department`,
          `Service Date`,
          `Type`,
          `Particulars`,
          `Username`,
        ],
      },
      tieup: {
        title: `Tie-up History`,
        description: `Tie-up history entries stored in tieup_history.`,
        emptyTitle: `No tie-up history found`,
        tableLabel: `Tie-up history entries`,
        searchPlaceholder: `Search tie-up history`,
        columns: [
          [`Post Date`, `timestamp`],
          [`Report No.`, `reportNumber`],
          [`Equipment`, `equipmentName`],
          [`Serial Number`, `serialNumber`],
          [`Department`, `department`],
          [`Service Date`, `serviceDate`],
          [`Type`, `serviceType`],
          [`Particulars`, `notes`, `history-notes-cell primary-cell`],
          [`Username`, `user`],
        ],
        exportHeaders: [
          `Post Date`,
          `Report No.`,
          `Equipment`,
          `Serial Number`,
          `Department`,
          `Service Date`,
          `Type`,
          `Particulars`,
          `Username`,
        ],
      },
    },
    config = sourceConfigs[source] || sourceConfigs.general,
    rawNotes = (record) =>
      source === `general`
        ? record.description || record.noteComment || `—`
        : record.noteComment || record.particulars || record.description || `—`,
    compactNotes = (record) => {
      let value = String(rawNotes(record) || `—`)
        .replace(/\s+/g, ` `)
        .trim();
      return value.length > 150 ? `${value.slice(0, 147).trimEnd()}...` : value;
    },
    actionLabel = (record) =>
      ({
        ADD: `Added`,
        ADDED: `Added`,
        CREATE: `Added`,
        CREATED: `Added`,
        UPDATE: `Updated`,
        UPDATED: `Updated`,
        EDIT: `Updated`,
        EDITED: `Updated`,
        DELETE: `Deleted`,
        DELETED: `Deleted`,
      })[String(record.action || ``).toUpperCase()] ||
      record.action ||
      `—`,
    cellValue = (record, key, compact = !0) => {
      if (key === `timestamp`)
        return record.timestamp ? Eb(record.timestamp, !0) : `—`;
      if (key === `serviceDate`)
        return record.serviceDate ? Eb(record.serviceDate) : `—`;
      if (key === `action`) return $(actionLabel(record));
      if (key === `recordId`)
        return $(record.entityId || record.assetId || `—`);
      if (key === `notes`)
        return $(compact ? compactNotes(record) : rawNotes(record));
      return $(record[key] || `—`);
    },
    detail = (label, value, full = !1) =>
      `<div${full ? ` class="detail-span-full"` : ``}><dt>${$(label)}</dt><dd>${value}</dd></div>`,
    detailContent = (record) => {
      if (source === `general`)
        return `<dl class="detail-list">${detail(`Timestamp`, record.timestamp ? Eb(record.timestamp, !0) : `—`)}${detail(`Action`, $(actionLabel(record)))}${detail(`Module`, $(record.module || `—`))}${detail(`Record ID`, $(record.entityId || record.assetId || `—`))}${detail(`Description`, $(rawNotes(record)), !0)}${detail(`Department`, $(record.department || `Unassigned`))}${detail(`User`, $(record.user || record.username || `Unknown user`))}${detail(`Audit Source`, $(record.auditSource || `—`))}</dl>`;
      if (source === `asset`)
        return `<dl class="detail-list">${detail(`Post Date`, record.timestamp ? Eb(record.timestamp, !0) : `—`)}${detail(`Asset ID`, $(record.assetId || `—`))}${detail(`Service Date`, record.serviceDate ? Eb(record.serviceDate) : `—`)}${detail(`Type`, $(record.serviceType || `—`))}${detail(`Notes/Comments`, $(rawNotes(record)), !0)}${detail(`Biomed Ref`, $(record.biomedRef || `—`))}${detail(`Document Ref`, $(record.documentRef || `—`))}${detail(`Department`, $(record.department || `Unassigned`))}${detail(`Asset Custodian`, $(record.assetCustodian || `—`))}${detail(`Username`, $(record.user || record.username || `Unknown user`))}${detail(`Labor Cost`, record.laborCost ?? `—`)}${detail(`Part Cost`, record.partCost ?? `—`)}</dl>`;
      return `<dl class="detail-list">${detail(`Post Date`, record.timestamp ? Eb(record.timestamp, !0) : `—`)}${detail(`Report No.`, $(record.reportNumber || `—`))}${detail(`Equipment`, $(record.equipmentName || `—`))}${detail(`Serial Number`, $(record.serialNumber || `—`))}${detail(`Department`, $(record.department || `Unassigned`))}${detail(`Service Date`, record.serviceDate ? Eb(record.serviceDate) : `—`)}${detail(`Type`, $(record.serviceType || `—`))}${detail(`Username`, $(record.user || record.username || `Unknown user`))}${detail(`Particulars`, $(rawNotes(record)), !0)}</dl>`;
    },
    exportRow = (record) => {
      if (source === `general`)
        return [
          record.timestamp ? Eb(record.timestamp, !0) : `—`,
          actionLabel(record),
          record.module || `—`,
          record.entityId || record.assetId || `—`,
          rawNotes(record),
          record.department || `Unassigned`,
          record.user || record.username || `Unknown user`,
        ];
      if (source === `asset`)
        return [
          record.timestamp ? Eb(record.timestamp, !0) : `—`,
          record.assetId || `—`,
          record.serviceDate ? Eb(record.serviceDate) : `—`,
          record.serviceType || `—`,
          rawNotes(record),
          record.biomedRef || `—`,
          record.documentRef || `—`,
          record.department || `Unassigned`,
          record.assetCustodian || `—`,
          record.user || record.username || `Unknown user`,
          record.laborCost ?? `—`,
          record.partCost ?? `—`,
        ];
      return [
        record.timestamp ? Eb(record.timestamp, !0) : `—`,
        record.reportNumber || `—`,
        record.equipmentName || `—`,
        record.serialNumber || `—`,
        record.department || `Unassigned`,
        record.serviceDate ? Eb(record.serviceDate) : `—`,
        record.serviceType || `—`,
        rawNotes(record),
        record.user || record.username || `Unknown user`,
      ];
    },
    fetchEvents = async (all = !1) => {
      let params = new URLSearchParams({
          source,
          page: String(pagination.page),
          pageSize: String(pagination.pageSize),
        }),
        query = searchTerm.trim();
      query && params.set(`search`, query);
      all && params.set(`all`, `1`);
      let response = await fetch(
          `${window.__AMS_API_BASE__ || `api`}/audit-log.php?${params.toString()}`,
          {
            method: `GET`,
            credentials: `same-origin`,
            headers: { Accept: `application/json` },
          },
        ),
        payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.ok)
        throw Error(
          payload.error || `The requested history could not be loaded.`,
        );
      return payload;
    },
    renderLoading = () => {
      main.innerHTML = `${ax(config.title, config.description)}<section class="panel table-panel audit-log-panel mobile-card-table"><div class="table-toolbar"><label class="search-control">${Ob(`search`)}<input type="search" value="${$(searchTerm)}" placeholder="${$(config.searchPlaceholder)}" aria-label="${$(config.searchPlaceholder)}" disabled></label><span class="table-result-count" aria-live="polite">Loading events…</span></div><div class="table-scroll" tabindex="0" aria-label="${$(config.tableLabel)}"><table class="data-table audit-log-table history-source-table history-source-${source}"><thead><tr>${config.columns.map(([label]) => `<th>${$(label)}</th>`).join(``)}<th class="actions-column">Details</th></tr></thead><tbody><tr class="empty-table-row"><td colspan="${config.columns.length + 1}">${Lb(`Loading ${config.title.toLowerCase()}`, `Retrieving the requested page from MySQL.`, `loader-circle`)}</td></tr></tbody></table></div></section>`;
      Db(main);
    },
    renderError = (error) => {
      main.innerHTML = `${ax(config.title, config.description)}<section class="panel feature-load-error" role="alert">${Lb(`${config.title} could not be loaded`, error.message || `Refresh and try again.`, `triangle-alert`)}<button class="button primary" type="button" data-audit-retry>Try again</button></section>`;
      main
        .querySelector(`[data-audit-retry]`)
        ?.addEventListener(`click`, () => loadPage(!0));
      Db(main);
    },
    renderResult = (payload, focusSearch = !1) => {
      currentRows = Array.isArray(payload.rows) ? payload.rows : [];
      pagination.page = Number(payload.page) || 1;
      pagination.pageSize = Number(payload.pageSize) || 10;
      let totalRows = Number(payload.totalRows) || 0,
        pageData = {
          page: pagination.page,
          pageSize: pagination.pageSize,
          totalRows,
          totalPages: Math.max(1, Number(payload.totalPages) || 1),
          start: Number(payload.start) || 0,
          end: Number(payload.end) || 0,
          firstRow: Number(payload.firstRow) || 0,
          lastRow: Number(payload.lastRow) || 0,
          rows: currentRows,
        },
        rowsHtml = currentRows
          .map(
            (record) =>
              `<tr data-record-id="${$(record.id)}">${config.columns
                .map(
                  ([label, key, className = ``]) =>
                    `<td data-label="${$(label)}"${className ? ` class="${className}"` : ``}><span class="history-cell-content">${cellValue(record, key)}</span></td>`,
                )
                .join(
                  ``,
                )}<td data-label="Details"><div class="row-actions"><button class="icon-button" type="button" data-view="${$(record.id)}" aria-label="View ${$(config.title)} details" title="View details">${Ob(`eye`)}</button></div></td></tr>`,
          )
          .join(``);
      main.innerHTML = `${ax(config.title, config.description, hasPermission(`audit.view`) ? `<button class="button secondary" data-export ${totalRows ? `` : `disabled`}>${Ob(`upload`)} Export view</button>` : ``)}<section class="panel table-panel audit-log-panel mobile-card-table"><div class="table-toolbar"><label class="search-control">${Ob(`search`)}<input type="search" value="${$(searchTerm)}" placeholder="${$(config.searchPlaceholder)}" aria-label="${$(config.searchPlaceholder)}"></label><span class="table-result-count" aria-live="polite">${totalRows.toLocaleString()} events</span></div><div class="table-scroll" tabindex="0" aria-label="${$(config.tableLabel)}"><table class="data-table audit-log-table history-source-table history-source-${source}"><thead><tr>${config.columns.map(([label]) => `<th>${$(label)}</th>`).join(``)}<th class="actions-column">Details</th></tr></thead><tbody>${rowsHtml || `<tr class="empty-table-row"><td colspan="${config.columns.length + 1}">${Lb(config.emptyTitle, `Try a different search term.`, `search-x`)}</td></tr>`}</tbody></table></div><footer class="table-footer table-pagination" data-audit-pagination></footer></section>`;
      AMSTablePagination.mount(
        main.querySelector(`[data-audit-pagination]`),
        pageData,
        pagination,
        () => loadPage(),
        { label: `events` },
      );
      let searchInput = main.querySelector(`input[type=search]`);
      searchInput?.addEventListener(`input`, (event) => {
        searchTerm = event.target.value;
        AMSTablePagination.reset(pagination);
        loadPage(!1, !0);
      });
      if (focusSearch && searchInput)
        requestAnimationFrame(() => {
          searchInput.focus({ preventScroll: !0 });
          searchInput.setSelectionRange(
            searchInput.value.length,
            searchInput.value.length,
          );
        });
      main
        .querySelector(`[data-export]`)
        ?.addEventListener(`click`, async (event) => {
          let button = event.currentTarget;
          try {
            button.disabled = !0;
            button.setAttribute(`aria-busy`, `true`);
            let exportPayload = await fetchEvents(!0),
              records = Array.isArray(exportPayload.rows)
                ? exportPayload.rows
                : [];
            Tx(config.title, config.exportHeaders, records.map(exportRow));
          } catch (error) {
            kb(error.message, `error`);
          } finally {
            button.disabled = !1;
            button.removeAttribute(`aria-busy`);
          }
        });
      main
        .querySelector(`.history-source-table`)
        ?.addEventListener(`click`, (event) => {
          let button = event.target.closest(`[data-view]`);
          if (!button) return;
          let record = currentRows.find(
            (item) => String(item.id) === button.dataset.view,
          );
          if (!record)
            return kb(`That history entry could not be opened.`, `error`);
          Mb({
            title: source === `general` ? actionLabel(record) : config.title,
            description: record.timestamp
              ? Eb(record.timestamp, !0)
              : config.title,
            content: detailContent(record),
            onConfirm: null,
            cancelText: `Close`,
          });
        });
      Db(main);
    },
    loadPage = async (showLoading = !1, focusSearch = !1) => {
      let version = ++requestVersion;
      if (showLoading || !main.querySelector(`.audit-log-panel`))
        renderLoading();
      else
        main
          .querySelector(`.audit-log-panel`)
          ?.setAttribute(`aria-busy`, `true`);
      try {
        let payload = await fetchEvents();
        if (version !== requestVersion) return;
        renderResult(payload, focusSearch);
      } catch (error) {
        if (version !== requestVersion) return;
        renderError(error);
      }
    };
  renderLoading();
  loadPage();
}
function Dx() {
  let e = document.querySelector(`#app-main`),
    t = null,
    pagination = AMSTablePagination.createState(`information-report`),
    n = () => {
      let r = t || [],
        pageData = AMSTablePagination.paginate(r, pagination);
      e.innerHTML = `${ax(`Asset information report`, `Filter the live asset registry and export exactly what is shown.`)}<section class="report-workflow-intro" aria-label="Report workflow"><span>${Ob(`sliders-horizontal`)}</span><div><p class="eyebrow">THREE-STEP WORKFLOW</p><h2>Filter, review, then export</h2><p>Generate a live preview before downloading. Every matching filtered record is exported, not only the current page.</p></div><ol><li><strong>1</strong>Set filters</li><li><strong>2</strong>Review results</li><li><strong>3</strong>Choose format</li></ol></section><section class="report-layout"><article class="panel report-filter"><div class="panel-header"><div><p class="eyebrow">STEP 1 · PARAMETERS</p><h2>Choose asset filters</h2><p>Category is required. Other filters are optional.</p></div><span class="panel-icon">${Ob(`sliders-horizontal`)}</span></div><form id="information-form" class="form-grid two-columns">${Pb({ label: `Category`, name: `categoryId`, required: !0, options: sx(`categories`) })}${Pb({ label: `Status`, name: `statusId`, options: sx(`statuses`) })}${Pb({ label: `PMS provider`, name: `providerId`, options: sx(`providers`) })}${Pb({ label: `Department`, name: `departmentId`, options: sx(`departments`) })}${Pb({ label: `PMS date from`, name: `fromDate`, type: `date` })}${Pb({ label: `PMS date to`, name: `toDate`, type: `date` })}<div class="form-actions full"><button class="button secondary" type="reset">${Ob(`rotate-ccw`)} Clear</button><button class="button primary" type="submit">${Ob(`file-search`)} Generate report</button></div></form></article>
      <article class="panel report-results mobile-card-table ${t === null ? `waiting` : ``}" aria-live="polite">${
        t === null
          ? Lb(
              `Ready when you are`,
              `Choose report parameters, then generate a preview.`,
              `file-chart-column`,
            )
          : `<div class="panel-header"><div><p class="eyebrow">STEP 2 · PREVIEW</p><h2>${r.length} matching asset${r.length === 1 ? `` : `s`}</h2><p>Review the generated records before continuing to export.</p></div><button class="button secondary" type="button" data-report-export ${r.length ? `` : `disabled`}>${Ob(`upload`)} Export results</button></div><div class="table-scroll report-preview-scroll" tabindex="0" aria-label="Asset information report results"><table class="data-table report-preview-table"><thead><tr>${mx.map((e) => `<th>${e}</th>`).join(``)}</tr></thead><tbody>${pageData.rows
              .map(
                (e) =>
                  `<tr>${hx(e)
                    .map(
                      (e, t) =>
                        `<td data-label="${$(mx[t])}" class="${t === 0 ? `primary-cell` : ``}">${t === 5 ? Ib(e) : $(t === 6 ? Eb(e) : e)}</td>`,
                    )
                    .join(``)}</tr>`,
              )
              .join(``) ||
              `<tr class="empty-table-row"><td colspan="${mx.length}">${Lb(
                `No matching assets`,
                `Adjust one or more filters and try again.`,
                `search-x`,
              )}</td></tr>`}</tbody></table></div><footer class="table-footer table-pagination" data-report-pagination></footer>`
      }</article></section>`;
      let i = e.querySelector(`#information-form`);
      (i.addEventListener(`reset`, () => {
        (AMSTablePagination.reset(pagination), (t = null), setTimeout(n));
      }),
        i.addEventListener(`submit`, (e) => {
          if ((e.preventDefault(), !i.reportValidity())) return;
          let r = Fb(i);
          if (!$v(r.fromDate, r.toDate))
            return kb(
              `The start date must be on or before the end date.`,
              `error`,
            );
          ((t = ey(S.list(`assets`), r).map(cx)),
            AMSTablePagination.reset(pagination),
            S.log(
              `GENERATED`,
              `Reports`,
              `Asset information report generated (${t.length} results)`,
            ),
            n());
        }),
        AMSTablePagination.mount(
          e.querySelector(`[data-report-pagination]`),
          pageData,
          pagination,
          n,
          { label: `assets` },
        ),
        e
          .querySelector(`[data-report-export]`)
          ?.addEventListener(`click`, () =>
            Tx(`Asset information report`, mx, r.map(hx)),
          ),
        Db(e));
    };
  n();
}
function renderPortfolioReport() {
  let e = document.querySelector(`#app-main`),
    t = null,
    pagination = AMSTablePagination.createState(`purchase-price-report`),
    n = [
      { value: `all`, label: `All prices` },
      { value: `below-100000`, label: `Below ₱100,000` },
      { value: `100000-499999`, label: `₱100,000 – ₱499,999` },
      { value: `500000-above`, label: `₱500,000 and above` },
    ],
    r = () => {
      e.innerHTML = `${ax(`Purchase price report`, `Summarize asset counts and purchase prices by category.`)}<section class="report-workflow-intro" aria-label="Report workflow"><span>${Ob(`chart-no-axes-column-increasing`)}</span><div><p class="eyebrow">PORTFOLIO ANALYSIS</p><h2>Build a purchase-price summary</h2><p>Compare category totals and averages, then export the generated breakdown.</p></div><ol><li><strong>1</strong>Set range</li><li><strong>2</strong>Review totals</li><li><strong>3</strong>Choose format</li></ol></section><section class="report-layout"><article class="panel report-filter"><div class="panel-header"><div><p class="eyebrow">STEP 1 · PARAMETERS</p><h2>Purchase price filters</h2><p>Both filters are optional.</p></div><span class="panel-icon">${Ob(`chart-no-axes-column-increasing`)}</span></div><form id="other-form" class="form-grid">${Pb({ label: `Purchase price range`, name: `range`, options: n })}${Pb({ label: `Category`, name: `categoryId`, options: [{ value: `all`, label: `All categories` }, ...sx(`categories`)] })}<div class="form-actions"><button class="button secondary" type="reset">${Ob(`rotate-ccw`)} Clear</button><button class="button primary" type="submit">${Ob(`chart-column`)} Generate report</button></div></form></article><article class="panel report-results mobile-card-table ${t === null ? `waiting` : ``}" aria-live="polite">${t === null ? Lb(`Build a purchase price summary`, `Select optional filters and generate the report.`, `chart-pie`) : kx(t, pagination)}</article></section>`;
      let i = e.querySelector(`#other-form`);
      (i.addEventListener(`reset`, () => {
        (AMSTablePagination.reset(pagination), (t = null), setTimeout(r));
      }),
        i.addEventListener(`submit`, (e) => {
          e.preventDefault();
          let n = Fb(i);
          ((t = ry(
            S.list(`assets`).filter(
              (e) =>
                (!n.categoryId ||
                  n.categoryId === `all` ||
                  e.categoryId === n.categoryId) &&
                ny(e.value, n.range),
            ),
            (e) => S.resolve(`categories`, e),
          )),
            AMSTablePagination.reset(pagination),
            S.log(
              `GENERATED`,
              `Reports`,
              `Purchase price report generated (${t.count} assets)`,
            ),
            r());
        }),
        t &&
          AMSTablePagination.mount(
            e.querySelector(`[data-other-pagination]`),
            AMSTablePagination.paginate(t.groups, pagination),
            pagination,
            r,
            { label: `categories` },
          ),
        e.querySelector(`[data-other-export]`)?.addEventListener(`click`, () =>
          Tx(
            `Purchase price report`,
            [
              `Category`,
              `Asset count`,
              `Total purchase price`,
              `Average purchase price`,
            ],
            t.groups.map((e) => [
              e.category,
              e.count,
              Tb(e.value),
              Tb(e.value / e.count),
            ]),
          ),
        ),
        Db(e));
    };
  r();
}
function kx(e, pagination) {
  let pageData = AMSTablePagination.paginate(e.groups, pagination);
  return `<div class="report-summary"><div><span>Categories</span><strong>${e.groups.length}</strong></div><div><span>Total assets</span><strong>${e.count}</strong></div><div><span>Total purchase price</span><strong>${Tb(e.value)}</strong></div></div><div class="panel-header"><div><p class="eyebrow">STEP 2 · PREVIEW</p><h2>Purchase price breakdown</h2><p>Category totals and per-asset averages from the current filters.</p></div><button class="button secondary" type="button" data-other-export ${e.groups.length ? `` : `disabled`}>${Ob(`upload`)} Export results</button></div><div class="table-scroll report-preview-scroll" tabindex="0" aria-label="Purchase price report results"><table class="data-table report-preview-table"><thead><tr><th>Category</th><th>Asset count</th><th>Total purchase price</th><th>Average purchase price</th></tr></thead><tbody>${pageData.rows.map((e) => `<tr><td class="primary-cell" data-label="Category">${$(e.category)}</td><td data-label="Asset count">${e.count}</td><td data-label="Total purchase price">${Tb(e.value)}</td><td data-label="Average purchase price">${Tb(e.value / e.count)}</td></tr>`).join(``) || `<tr class="empty-table-row"><td colspan="4">${Lb(`No matching data`, `Try a broader category or purchase price range.`, `search-x`)}</td></tr>`}</tbody></table></div><footer class="table-footer table-pagination" data-other-pagination></footer>`;
}
var userRightsPermissions = [
  [`dashboard`, `Dashboard`, `View operational summaries`],
  [`assets.view`, `View assets`, `Open asset lists and details`],
  [`assets.manage`, `Manage assets`, `Create, edit, and delete assets`],
  [`pms.manage`, `Manage PMS`, `Update PMS schedules and status`],
  [
    `agreements.manage`,
    `Manage agreements`,
    `Maintain rental and tie-up records`,
  ],
  [
    `documents.manage`,
    `Manage documents`,
    `Upload, download, and remove files`,
  ],
  [`reports.view`, `Reports and exports`, `Generate and export reports`],
  [`database.manage`, `Database setup`, `Maintain reference data and users`],
  [`audit.view`, `Audit log`, `Review recorded system activity`],
];
