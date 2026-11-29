/**
 * Asset and agreement lists, forms, details, histories, and barcode routes.
 * Document storage and upload workflows live in app-documents.js.
 */
function normalizeAssetIdentityValue(value) {
  return String(value ?? ``)
    .trim()
    .toLowerCase();
}
function assetsShareUniqueIdentity(existingAsset, candidateAsset) {
  let existingAssetId = normalizeAssetIdentityValue(existingAsset?.assetId),
    existingBizboxCode = normalizeAssetIdentityValue(existingAsset?.bizboxCode),
    existingSerial = normalizeAssetIdentityValue(existingAsset?.serial),
    candidateAssetId = normalizeAssetIdentityValue(candidateAsset?.assetId),
    candidateBizboxCode = normalizeAssetIdentityValue(
      candidateAsset?.bizboxCode,
    ),
    candidateSerial = normalizeAssetIdentityValue(candidateAsset?.serial);
  return Boolean(
    (candidateAssetId && existingAssetId === candidateAssetId) ||
    (candidateBizboxCode && existingBizboxCode === candidateBizboxCode) ||
    (candidateSerial && existingSerial === candidateSerial),
  );
}
function renderAssetList() {
  let e = document.querySelector(`#app-main`),
    t = ``,
    n = ``,
    pagination = AMSTablePagination.createState(`asset-list`),
    i = [],
    a = [],
    o = hasPermission(`assets.manage`),
    s = hasPermission(`reports.view`),
    departmentFilter = ``,
    pmsFrom = ``,
    pmsTo = ``,
    l = () => {
      let e = S.snapshot(),
        t = (t) => new Map((e[t] || []).map((e) => [e.id, e.name || `—`])),
        n = {
          category: t(`categories`),
          status: t(`statuses`),
          department: t(`departments`),
          supplier: t(`suppliers`),
          provider: t(`providers`),
          risk: t(`riskCodes`),
          manufacturer: t(`manufacturers`),
        };
      i = (e.assets || [])
        .filter((e) => Number(e.isDeleted) !== 1)
        .map((e) => ({
          ...e,
          category: n.category.get(e.categoryId) || `—`,
          status: n.status.get(e.statusId) || `—`,
          department: n.department.get(e.departmentId) || `—`,
          supplier: n.supplier.get(e.supplierId) || `—`,
          provider: n.provider.get(e.providerId) || `—`,
          risk: n.risk.get(e.riskCodeId) || `—`,
          manufacturer: n.manufacturer.get(e.manufacturerId) || `—`,
        }))
        .sort(
          (e, t) =>
            (Date.parse(t.createdAt || ``) || 0) -
            (Date.parse(e.createdAt || ``) || 0),
        );
    },
    renderAssetRows = () => {
      let filteredAssets = ey(i, {
        statusId: n,
        departmentId: departmentFilter,
        fromDate: pmsFrom,
        toDate: pmsTo,
        query: t,
      });
      if (pmsFrom || pmsTo)
        filteredAssets.sort(
          (e, t) =>
            String(e.nextPms || `9999-12-31`).localeCompare(
              String(t.nextPms || `9999-12-31`),
            ) || String(e.assetId || ``).localeCompare(String(t.assetId || ``)),
        );
      let pageData = AMSTablePagination.paginate(filteredAssets, pagination);
      a = filteredAssets;
      let assetTableBody = e.querySelector(`[data-assets-body]`),
        d = e.querySelector(`[data-assets-match-count]`),
        filterChips = e.querySelector(`[data-active-filters]`),
        paginationFooter = e.querySelector(`[data-assets-pagination]`),
        g = e.querySelector(`[data-export]`);
      ((assetTableBody.innerHTML =
        pageData.rows
          .map(
            (e) =>
              `<tr data-record-id="${$(e.id)}"><td class="primary-cell" data-label="Asset ID"><a href="#asset-details?id=${encodeURIComponent(e.id)}">${$(e.assetId)}</a></td><td data-label="Bizbox Code">${$(e.bizboxCode || `—`)}</td><td data-label="Equipment">${$(e.equipment)}</td><td data-label="Model">${$(e.model)}</td><td data-label="Department">${$(e.department)}</td><td data-label="Status">${Ib(e.status)}</td><td data-label="Next PMS">${Eb(e.nextPms)}</td><td data-label="Actions"><div class="row-actions"><a class="icon-button" href="#asset-details?id=${encodeURIComponent(e.id)}" aria-label="View ${$(e.assetId)}" title="View asset">${Ob(`eye`)}</a><a class="icon-button" href="#asset-history?id=${encodeURIComponent(e.id)}" aria-label="View history for ${$(e.assetId)}">${Ob(`history`)}</a>${o ? `<button class="icon-button" type="button" data-edit="${$(e.id)}" aria-label="Edit ${$(e.assetId)}">${Ob(`pencil`)}</button><button class="icon-button danger-text" type="button" data-delete="${$(e.id)}" aria-label="Delete ${$(e.assetId)}">${Ob(`trash-2`)}</button>` : ``}</div></td></tr>`,
          )
          .join(``) ||
        `<tr class="empty-table-row"><td colspan="8">${Lb(`No matching assets`, `Adjust the search, department, status, or PMS date filters.`, `search-x`)}</td></tr>`),
        (d.textContent = `${filteredAssets.length} matching records`),
        (filterChips.innerHTML = [
          t
            ? `<button type="button" data-clear-filter="search"><span>Search</span>${$(t)}${Ob(`x`)}</button>`
            : ``,
          n
            ? `<button type="button" data-clear-filter="status"><span>Status</span>${$(e.querySelector(`[data-status]`).selectedOptions[0]?.textContent || ``)}${Ob(`x`)}</button>`
            : ``,
          departmentFilter
            ? `<button type="button" data-clear-filter="department"><span>Department</span>${$(e.querySelector(`[data-department]`).selectedOptions[0]?.textContent || ``)}${Ob(`x`)}</button>`
            : ``,
          pmsFrom
            ? `<button type="button" data-clear-filter="pmsFrom"><span>PMS from</span>${Eb(pmsFrom)}${Ob(`x`)}</button>`
            : ``,
          pmsTo
            ? `<button type="button" data-clear-filter="pmsTo"><span>PMS to</span>${Eb(pmsTo)}${Ob(`x`)}</button>`
            : ``,
        ].join(``)),
        (filterChips.hidden = !filterChips.innerHTML),
        g && (g.disabled = !filteredAssets.length),
        AMSTablePagination.mount(
          paginationFooter,
          pageData,
          pagination,
          renderAssetRows,
          { label: `assets` },
        ),
        Db(assetTableBody));
    };
  l();
  e.innerHTML = `${ax(
    `Asset List`,
    `Search, maintain, and inspect hospital-owned equipment.`,
    `${s ? `<button class="button secondary" type="button" data-export>${Ob(`upload`)} Export view</button>` : ``}${o ? `<button class="button primary" type="button" data-add>${Ob(`plus`)} Add asset</button>` : ``}`,
  )}
    <section class="panel table-panel mobile-card-table"><div class="table-toolbar asset-table-toolbar"><div class="filter-row asset-filter-row"><div class="search-control search-control-with-action">${Ob(`search`)}<input type="search" placeholder="Search assets" aria-label="Search assets" data-search-immediate><button class="search-scan-button" type="button" data-search-barcode aria-label="Scan with a handheld barcode reader" title="Scan with handheld barcode reader">${Ob(`scan-barcode`)}</button></div><label class="compact-select"><span class="sr-only">Filter by status</span><select data-status><option value="">All statuses</option>${sx(
      `statuses`,
    )
      .map((e) => `<option value="${e.value}">${$(e.label)}</option>`)
      .join(
        ``,
      )}</select></label><label class="compact-select department-filter"><span class="sr-only">Filter by department</span><select data-department><option value="">All departments</option>${sx(
      `departments`,
    )
      .map((e) => `<option value="${e.value}">${$(e.label)}</option>`)
      .join(
        ``,
      )}</select></label><div class="pms-date-filter" role="group" aria-label="Filter by Next PMS date range"><strong>Next PMS</strong><label><span>From</span><input type="date" data-pms-from aria-label="Next PMS from date"></label><label><span>To</span><input type="date" data-pms-to aria-label="Next PMS to date"></label></div></div><span class="table-result-count" data-assets-match-count aria-live="polite"></span></div>
    <div class="filter-chips" data-active-filters aria-label="Active filters" hidden></div>
    <div class="table-scroll" tabindex="0" aria-label="Asset registry table"><table class="data-table asset-list-table"><thead><tr>${mx.map((e) => `<th>${e}</th>`).join(``)}<th class="actions-column">Actions</th></tr></thead><tbody data-assets-body></tbody></table></div>
    <footer class="table-footer table-pagination" data-assets-pagination></footer></section>`;
  (e.querySelector(`[data-add]`)?.addEventListener(`click`, () => _x()),
    e.querySelector(`input[type=search]`).addEventListener(`input`, (e) => {
      ((t = e.target.value.toLowerCase().trim()),
        AMSTablePagination.reset(pagination),
        renderAssetRows());
    }),
    e.querySelector(`[data-search-barcode]`).addEventListener(`click`, () =>
      openAssetSearchScanner((e) => {
        let n = document.querySelector(
          `#app-main input[aria-label="Search assets"]`,
        );
        ((t = e.assetId.toLowerCase()),
          AMSTablePagination.reset(pagination),
          (n.value = e.assetId),
          renderAssetRows());
        (n.focus(), n.select());
      }),
    ),
    e.querySelector(`[data-status]`).addEventListener(`change`, (e) => {
      ((n = e.target.value),
        AMSTablePagination.reset(pagination),
        renderAssetRows());
    }),
    e.querySelector(`[data-department]`).addEventListener(`change`, (e) => {
      ((departmentFilter = e.target.value),
        AMSTablePagination.reset(pagination),
        renderAssetRows());
    }),
    (() => {
      let t = e.querySelector(`[data-pms-from]`),
        n = e.querySelector(`[data-pms-to]`),
        i = () => {
          let e = $v(t.value, n.value),
            a = e ? `` : `The PMS From date must be on or before the To date.`;
          (t.setCustomValidity(a),
            n.setCustomValidity(a),
            (t.max = n.value),
            (n.min = t.value));
          if (!e) return n.reportValidity();
          ((pmsFrom = t.value),
            (pmsTo = n.value),
            AMSTablePagination.reset(pagination),
            renderAssetRows());
        };
      (t.addEventListener(`change`, i), n.addEventListener(`change`, i));
    })(),
    e
      .querySelector(`[data-active-filters]`)
      .addEventListener(`click`, (event) => {
        let control = event.target.closest(`[data-clear-filter]`);
        if (!control) return;
        let filter = control.dataset.clearFilter;
        if (filter === `search`) {
          t = ``;
          e.querySelector(`[data-search-immediate]`).value = ``;
        } else if (filter === `status`) {
          n = ``;
          e.querySelector(`[data-status]`).value = ``;
        } else if (filter === `department`) {
          departmentFilter = ``;
          e.querySelector(`[data-department]`).value = ``;
        } else if (filter === `pmsFrom`) {
          pmsFrom = ``;
          e.querySelector(`[data-pms-from]`).value = ``;
          e.querySelector(`[data-pms-to]`).min = ``;
        } else if (filter === `pmsTo`) {
          pmsTo = ``;
          e.querySelector(`[data-pms-to]`).value = ``;
          e.querySelector(`[data-pms-from]`).max = ``;
        }
        AMSTablePagination.reset(pagination);
        renderAssetRows();
        e.querySelector(`[data-search-immediate]`).focus();
      }),
    e
      .querySelector(`[data-export]`)
      ?.addEventListener(`click`, () => Tx(`Asset registry`, mx, a.map(hx))),
    e.querySelector(`[data-assets-body]`).addEventListener(`click`, (e) => {
      let t = e.target.closest(`[data-edit]`),
        n = e.target.closest(`[data-delete]`);
      if (t) return _x(S.get(`assets`, t.dataset.edit));
      n &&
        Nb({
          title: `Delete asset?`,
          message: `The asset will be hidden from the website but retained in the database.`,
          onConfirm: () => {
            let e = n.dataset.delete;
            (S.remove(`assets`, e, {
              module: `Asset Registry`,
              label: `Asset`,
            }),
              S.waitForSave().finally(() => refreshPmsNotifications()),
              kb(`Asset deleted and hidden from the website.`),
              l(),
              renderAssetRows());
          },
        });
    }),
    renderAssetRows(),
    Db(e));
}
var assetCustodianOptions = [
    { value: `Biomedical`, label: `Biomedical` },
    { value: `Information Technology`, label: `Information Technology` },
    { value: `Engineering`, label: `Engineering` },
  ],
  assetCustodianPrefixes = {
    Biomedical: `B`,
    "Information Technology": `I`,
    Engineering: `E`,
  };
function generateNextAssetId(e) {
  let t = assetCustodianPrefixes[e];
  if (!t) return ``;
  let n = new Set(
      S.list(`assets`, { includeDeleted: !0 }).map((e) =>
        String(e.assetId || ``).toLowerCase(),
      ),
    ),
    r = S.snapshot().assetIdSequences || {},
    i = Math.max(
      Number(r[t]) || 0,
      ...S.list(`assets`, { includeDeleted: !0 }).map((e) => {
        let n = String(e.assetId || ``).match(
          new RegExp(`^AMS-${t}-(\\d+)$`, `i`),
        );
        return n ? Number(n[1]) : 0;
      }),
    ),
    a;
  do a = `AMS-${t}-${String((i += 1)).padStart(4, `0`)}`;
  while (n.has(a.toLowerCase()));
  return a;
}
function _x(e = null) {
  let now = new Date(),
    today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, `0`)}-${String(now.getDate()).padStart(2, `0`)}`,
    fields = [
      Pb({
        label: `Asset Custodian`,
        name: `custodian`,
        value: e?.custodian || ``,
        required: !0,
        options: assetCustodianOptions,
        help: e
          ? `The custodian can be updated, but the established Asset ID remains unchanged.`
          : `Your selection determines the Asset ID prefix.`,
        full: !0,
      }),
      Pb({
        label: `Asset ID`,
        name: `assetId`,
        value: e?.assetId || ``,
        required: !0,
        readonly: !0,
        placeholder: `Choose an asset custodian first`,
        help: e
          ? `Generated by the system and locked to protect the asset identity.`
          : `Generated automatically from the selected custodian and locked to prevent duplicates.`,
        full: !0,
      }),
      Pb({
        label: `Bizbox Code`,
        name: `bizboxCode`,
        value: e?.bizboxCode || ``,
        required: !0,
        placeholder: `Example: A000000001`,
        help: `Enter the asset code used in Bizbox.`,
        full: !0,
      }),
      Pb({
        label: `Equipment`,
        name: `equipment`,
        value: e?.equipment,
        required: !0,
      }),
      Pb({ label: `Model`, name: `model`, value: e?.model, required: !0 }),
      Pb({
        label: `Serial number`,
        name: `serial`,
        value: e?.serial,
        required: !0,
      }),
      Pb({
        label: `Category`,
        name: `categoryId`,
        value: e?.categoryId,
        required: !0,
        options: sx(`categories`),
      }),
      Pb({
        label: `Status`,
        name: `statusId`,
        value: e?.statusId || `status-1`,
        required: !0,
        options: sx(`statuses`),
      }),
      Pb({
        label: `Department`,
        name: `departmentId`,
        value: e?.departmentId,
        required: !0,
        options: sx(`departments`),
      }),
      Pb({
        label: `Supplier`,
        name: `supplierId`,
        value: e?.supplierId,
        required: !0,
        options: sx(`suppliers`),
      }),
      Pb({
        label: `PMS provider`,
        name: `providerId`,
        value: e?.providerId,
        required: !0,
        options: sx(`providers`),
      }),
      Pb({
        label: `Risk code`,
        name: `riskCodeId`,
        value: e?.riskCodeId,
        required: !0,
        options: sx(`riskCodes`),
      }),
      Pb({
        label: `Purchase Date`,
        name: `purchaseDate`,
        value: e?.purchaseDate || ``,
        type: `date`,
        max: today,
        required: !0,
      }),
      Pb({
        label: `Purchase Price`,
        name: `value`,
        value: e?.value || ``,
        type: `number`,
        min: `0`,
        required: !0,
      }),
      Pb({
        label: `End of Warranty`,
        name: `endOfWarranty`,
        value: e?.endOfWarranty || ``,
        type: `date`,
        min: e?.purchaseDate || ``,
        required: !0,
      }),
      Pb({
        label: `Expected Life (months)`,
        name: `expectedLifeMonths`,
        value: e?.expectedLifeMonths || ``,
        type: `number`,
        min: `1`,
        required: !0,
      }),
      Pb({
        label: `PMS frequency`,
        name: `pmsFrequency`,
        value: e?.pmsFrequency || `twice-yearly`,
        required: !0,
        options: [
          { value: `monthly`, label: `Monthly (every month)` },
          { value: `twice-yearly`, label: `Twice a year (every 6 months)` },
          { value: `trice-yearly`, label: `Trice a year (every 4 months)` },
          { value: `quarterly`, label: `Quarterly (every 3 months)` },
        ],
      }),
      Pb({
        label: `Last PMS`,
        name: `lastPms`,
        value: e?.lastPms || ``,
        type: `date`,
        required: !0,
      }),
      `<label class="field"><span>Next PMS (automatic)</span><input name="nextPms" type="date" value="${$(e?.nextPms || ``)}" readonly required aria-describedby="next-pms-help"><small id="next-pms-help">Calculated from the Last PMS date and frequency.</small></label>`,
    ],
    section = (title, description, icon, sectionFields) =>
      `<fieldset class="workflow-form-section"><legend><span class="workflow-section-icon">${Ob(icon)}</span><span><strong>${$(title)}</strong><small>${$(description)}</small></span></legend><div class="workflow-section-grid">${sectionFields.join(``)}</div></fieldset>`,
    t = [
      section(
        `Identity and classification`,
        `Core identifiers and the equipment classification used throughout AMS.`,
        `boxes`,
        fields.slice(0, 8),
      ),
      section(
        `Assignment and procurement`,
        `Ownership, department, supplier, risk, purchase, warranty, and lifecycle data.`,
        `building-2`,
        [fields[8], fields[9], fields[11], ...fields.slice(12, 16)],
      ),
      section(
        `Preventive maintenance`,
        `Service provider, schedule frequency, and calculated next PMS date.`,
        `wrench`,
        [fields[10], ...fields.slice(16)],
      ),
    ].join(``);
  let n = Mb({
    title: e ? `Edit asset` : `Register an asset`,
    description: `Keep ownership and maintenance data accurate for reporting.`,
    content: `<form id="asset-form" class="form-grid workflow-form">${t}</form>`,
    size: `large`,
    confirmText: e ? `Save asset` : `Register asset`,
    editForm: e ? `#asset-form` : null,
    onConfirm: async (t) => {
      let n = t.querySelector(`#asset-form`);
      if (!n.reportValidity()) return !1;
      let beforeSave = S.snapshot(),
        r = Fb(n);
      e || ((r.assetId = generateNextAssetId(r.custodian)), (r.id = r.assetId));
      if (
        ((r.bizboxCode = String(r.bizboxCode || ``)
          .trim()
          .toUpperCase()),
        (r.value = Number(r.value)),
        (r.expectedLifeMonths = Number(r.expectedLifeMonths)),
        (r.nextPms = Qx(r.lastPms, r.pmsFrequency)),
        (r.pFrequency =
          r.pmsFrequency === `monthly`
            ? `Monthly`
            : r.pmsFrequency === `quarterly`
              ? `Quarterly`
              : r.pmsFrequency === `trice-yearly`
                ? `Trice a year`
                : `Semiannual`),
        S.list(`assets`, { includeDeleted: !0 }).some(
          (t) => t.id !== e?.id && assetsShareUniqueIdentity(t, r),
        ))
      )
        throw Error(`Asset ID, Bizbox Code, and serial number must be unique.`);
      try {
        let i = await S.saveAsset(r, e ? `update` : `create`);
        (markRecordSaved(i.id),
          kb(e ? `Asset updated.` : `Asset registered.`),
          Kb().name === `dashboard`
            ? ux()
            : Kb().name === `asset-details`
              ? qb(`asset-details?id=${i.id}`, !0)
              : renderAssetList());
        return !0;
      } catch (error) {
        S.replaceState(beforeSave);
        throw error;
      }
    },
  });
  let r = n.querySelector(`#asset-form`),
    i = () => {
      r.elements.nextPms.value = Qx(
        r.elements.lastPms.value,
        r.elements.pmsFrequency.value,
      );
    },
    a = () => {
      e ||
        (r.elements.assetId.value = generateNextAssetId(
          r.elements.custodian.value,
        ));
    },
    validateWarrantyDate = () => {
      let purchaseDate = r.elements.purchaseDate.value,
        endOfWarranty = r.elements.endOfWarranty;
      endOfWarranty.min = purchaseDate;
      endOfWarranty.setCustomValidity(
        purchaseDate &&
          endOfWarranty.value &&
          endOfWarranty.value < purchaseDate
          ? `End of Warranty cannot be before the Purchase Date.`
          : ``,
      );
    };
  (r.elements.lastPms.addEventListener(`change`, i),
    r.elements.lastPms.addEventListener(`input`, i),
    r.elements.pmsFrequency.addEventListener(`change`, i),
    r.elements.custodian.addEventListener(`change`, a),
    r.elements.purchaseDate.addEventListener(`change`, validateWarrantyDate),
    r.elements.purchaseDate.addEventListener(`input`, validateWarrantyDate),
    r.elements.endOfWarranty.addEventListener(`change`, validateWarrantyDate),
    r.elements.endOfWarranty.addEventListener(`input`, validateWarrantyDate),
    i(),
    a(),
    validateWarrantyDate());
}
function renderAgreementList(e, t) {
  let n = document.querySelector(`#app-main`),
    r = ``,
    pagination = AMSTablePagination.createState(`agreement-${e}`),
    i = () => {
      let database = S.snapshot(),
        lookup = (collection) =>
          new Map(
            (database[collection] || []).map((record) => [
              record.id,
              record.name || `—`,
            ]),
          ),
        departments = lookup(`departments`),
        suppliers = lookup(`suppliers`),
        statuses = lookup(`statuses`),
        a = (database[e] || [])
          .filter((record) => Number(record.isDeleted) !== 1)
          .map((record) => ({
            ...record,
            department: departments.get(record.departmentId) || `—`,
            supplier: suppliers.get(record.supplierId) || `—`,
            status: statuses.get(record.statusId) || `—`,
          })),
        o = a.filter((e) =>
          Object.values(e).some((e) => String(e).toLowerCase().includes(r)),
        ),
        s = [
          `Equipment`,
          `Serial`,
          `Model`,
          `Department`,
          `Supplier`,
          `Status`,
          `End date`,
        ],
        pageData = AMSTablePagination.paginate(o, pagination),
        c = o.map((e) => [
          e.equipment,
          e.serial,
          e.model,
          e.department,
          e.supplier,
          e.status,
          e.endDate,
        ]),
        l = `${hasPermission(`reports.view`) ? `<button class="button secondary" data-export ${o.length ? `` : `disabled`}>${Ob(`upload`)} Export view</button>` : ``}<button class="button primary" data-add>${Ob(`plus`)} Add record</button>`,
        d = e === `tieups` ? `tieup` : `rental`;
      ((n.innerHTML = `${ax(t, `Maintain ${t.toLowerCase()} equipment agreements and assignment dates.`, l)}<section class="panel table-panel mobile-card-table"><div class="table-toolbar"><label class="search-control">${Ob(`search`)}<input type="search" value="${$(r)}" placeholder="Search ${$(t.toLowerCase())}" aria-label="Search ${$(t.toLowerCase())}"></label><span class="table-result-count" aria-live="polite">${o.length} records</span></div><div class="table-scroll" tabindex="0" aria-label="${$(t)} records"><table class="data-table agreement-list-table"><thead><tr>${s.map((e) => `<th>${e}</th>`).join(``)}<th class="actions-column">Actions</th></tr></thead><tbody>${pageData.rows.map((e) => `<tr data-record-id="${$(e.id)}"><td class="primary-cell" data-label="Equipment">${$(e.equipment)}</td><td data-label="Serial">${$(e.serial)}</td><td data-label="Model">${$(e.model)}</td><td data-label="Department">${$(e.department)}</td><td data-label="Supplier">${$(e.supplier)}</td><td data-label="Status">${Ib(e.status)}</td><td data-label="End date">${Eb(e.endDate)}</td><td data-label="Actions"><div class="row-actions"><a class="icon-button" href="#equipment-details?type=${d}&id=${encodeURIComponent(e.id)}" aria-label="View ${$(e.serial)}" title="View record">${Ob(`eye`)}</a><a class="icon-button" href="#equipment-history?type=${d}&id=${encodeURIComponent(e.id)}" aria-label="View history for ${$(e.serial)}">${Ob(`history`)}</a><button class="icon-button" data-edit="${e.id}" aria-label="Edit record">${Ob(`pencil`)}</button><button class="icon-button danger-text" data-delete="${e.id}" aria-label="Delete record">${Ob(`trash-2`)}</button></div></td></tr>`).join(``) || `<tr class="empty-table-row"><td colspan="8">${Lb(`No matching records`, `Try another search term.`, `search-x`)}</td></tr>`}</tbody></table></div><footer class="table-footer table-pagination" data-agreement-pagination></footer></section>`),
        AMSTablePagination.mount(
          n.querySelector(`[data-agreement-pagination]`),
          pageData,
          pagination,
          i,
          { label: `${d} agreements` },
        ),
        n.querySelector(`input[type=search]`).addEventListener(`input`, (e) => {
          ((r = e.target.value.toLowerCase()),
            AMSTablePagination.reset(pagination),
            i());
        }),
        n.querySelector(`[data-add]`).addEventListener(`click`, () => yx(e, t)),
        n
          .querySelector(`[data-export]`)
          ?.addEventListener(`click`, () => Tx(t, s, c)),
        n
          .querySelectorAll(`[data-edit]`)
          .forEach((n) =>
            n.addEventListener(`click`, () =>
              yx(e, t, S.get(e, n.dataset.edit)),
            ),
          ),
        n.querySelectorAll(`[data-delete]`).forEach((n) =>
          n.addEventListener(`click`, () =>
            Nb({
              title: `Delete agreement?`,
              message: `The agreement will be hidden from the website but retained in the database.`,
              onConfirm: () => {
                let recordId = n.dataset.delete;
                (S.remove(e, recordId, {
                  module: t,
                  label: `Agreement`,
                }),
                  kb(`Agreement deleted and hidden from the website.`),
                  i());
              },
            }),
          ),
        ),
        Db(n));
    };
  i();
}
function yx(e, t, n = null) {
  let identityFields = [
      Pb({
        label: `Equipment`,
        name: `equipment`,
        value: n?.equipment,
        required: !0,
      }),
      Pb({ label: `Model`, name: `model`, value: n?.model, required: !0 }),
      Pb({
        label: `Serial number`,
        name: `serial`,
        value: n?.serial,
        required: !0,
      }),
    ].join(``),
    assignmentFields = [
      Pb({
        label: `Department`,
        name: `departmentId`,
        value: n?.departmentId,
        required: !0,
        options: sx(`departments`),
      }),
      Pb({
        label: `Supplier`,
        name: `supplierId`,
        value: n?.supplierId,
        required: !0,
        options: sx(`suppliers`),
      }),
      Pb({
        label: `Status`,
        name: `statusId`,
        value: n?.statusId || `status-1`,
        required: !0,
        options: sx(`statuses`),
      }),
      Pb({
        label: `Contact number`,
        name: `contact`,
        value: n?.contact,
        required: !0,
      }),
    ].join(``),
    termFields = [
      Pb({
        label: `Start date`,
        name: `startDate`,
        value: n?.startDate,
        type: `date`,
        required: !0,
      }),
      Pb({
        label: `End date`,
        name: `endDate`,
        value: n?.endDate,
        type: `date`,
        required: !0,
      }),
    ].join(``),
    formSection = (title, description, icon, content) =>
      `<fieldset class="workflow-form-section"><legend><span class="workflow-section-icon">${Ob(icon)}</span><span><strong>${$(title)}</strong><small>${$(description)}</small></span></legend><div class="workflow-section-grid">${content}</div></fieldset>`,
    r = `<form id="equipment-form" class="form-grid workflow-form">${formSection(`Equipment identity`, `Identify the equipment covered by this agreement.`, `boxes`, identityFields)}${formSection(`Assignment and supplier`, `Record responsibility, supplier contact, and current status.`, `building-2`, assignmentFields)}${formSection(`Agreement term`, `Define the active date range for this equipment agreement.`, `calendar-days`, termFields)}</form>`;
  Mb({
    title: n ? `Edit ${t} record` : `Add ${t} record`,
    description: `Required fields are marked with an asterisk.`,
    content: r,
    size: `large`,
    editForm: n ? `#equipment-form` : null,
    onConfirm: (r) => {
      let i = r.querySelector(`form`);
      if (!i.reportValidity()) return !1;
      let a = Fb(i);
      if (a.endDate < a.startDate)
        throw Error(`End date must be on or after the start date.`);
      let o = n
        ? S.update(e, n.id, a, { module: t, label: `Agreement` })
        : S.create(e, { ...a, type: e }, { module: t, label: `Agreement` });
      (markRecordSaved(o.id),
        kb(n ? `Agreement updated.` : `Agreement created.`),
        renderAgreementList(e, t));
    },
  });
}
function xx(route, showHistory = !1) {
  let database = S.snapshot(),
    collection = route.get(`type`) === `tieup` ? `tieups` : `rental`,
    requestedId = route.get(`id`),
    record = requestedId
      ? (database[collection] || []).find(
          (item) => item.id === requestedId && Number(item.isDeleted) !== 1,
        )
      : (database[collection] || []).find(
          (item) => Number(item.isDeleted) !== 1,
        ),
    listTitle = collection === `tieups` ? `Tie-up List` : `Rental List`,
    routeName = collection === `tieups` ? `tie-up-list` : `rental-list`,
    lookup = (name, id) =>
      (database[name] || []).find((item) => item.id === id)?.name || `—`;
  if (!record) {
    qb(routeName, !0);
    return;
  }
  if (showHistory) {
    let activities = sortActivitiesNewestFirst(
        (database.audits || []).filter((audit) => audit.entityId === record.id),
      ),
      pagination = AMSTablePagination.createState(
        `agreement-history-${collection}-${record.id}`,
      ),
      actions = `<a class="button secondary" href="#${routeName}">${Ob(`arrow-left`)} Back to list</a><button class="button primary" type="button" data-add-history-entry>${Ob(`plus`)} Add history entry</button>`,
      main = document.querySelector(`#app-main`),
      renderHistory = () => {
        let pageData = AMSTablePagination.paginate(activities, pagination),
          host = main.querySelector(`[data-agreement-history-host]`);
        host.innerHTML = renderAgreementHistoryTable(
          activities,
          collection,
          pagination,
        );
        AMSTablePagination.mount(
          host.querySelector(`[data-agreement-history-pagination]`),
          pageData,
          pagination,
          renderHistory,
          { label: `history entries` },
        );
        Db(host);
      };
    main.innerHTML = `${ax(`${listTitle.replace(` List`, ``)} history`, `A chronological service record for ${record.serial}.`, actions)}<section class="history-summary" aria-label="${$(record.equipment)} agreement summary"><span class="equipment-icon">${Ob(`history`)}</span><div><p class="eyebrow">AGREEMENT RECORD</p><h2>${$(record.equipment)}</h2><p>${$(record.model)} · ${$(record.serial)}</p></div><span>${Ib(lookup(`statuses`, record.statusId))}</span></section><div data-agreement-history-host></div>`;
    main
      .querySelector(`[data-add-history-entry]`)
      ?.addEventListener(`click`, () =>
        showStructuredAgreementHistoryEntryModal(record, route, collection),
      );
    renderHistory();
    return;
  }

  let agreement = {
      ...record,
      department: lookup(`departments`, record.departmentId),
      supplier: lookup(`suppliers`, record.supplierId),
      status: lookup(`statuses`, record.statusId),
    },
    detail = (label, value) =>
      `<div><dt>${$(label)}</dt><dd>${value}</dd></div>`,
    historyRoute = `equipment-history?type=${collection === `tieups` ? `tieup` : `rental`}&id=${encodeURIComponent(record.id)}`;
  document.querySelector(`#app-main`).innerHTML =
    `${ax(agreement.equipment, `${listTitle} agreement · ${agreement.serial}`, `<a class="button secondary" href="#${routeName}">${Ob(`arrow-left`)} Back to list</a><button class="button primary" data-edit>${Ob(`pencil`)} Edit record</button>`)}
    <section class="detail-hero agreement-detail-hero" aria-label="Agreement summary"><div><span class="equipment-icon">${Ob(`boxes`)}</span><div><p>${$(listTitle.replace(` List`, ``).toUpperCase())} AGREEMENT</p><h2>${$(agreement.equipment)}</h2><span>${Ib(agreement.status)}</span></div></div><div class="detail-hero-stats agreement-hero-stats"><div><span>Serial number</span><strong>${$(agreement.serial)}</strong></div><div><span>Start date</span><strong>${Eb(agreement.startDate)}</strong></div><div><span>End date</span><strong>${Eb(agreement.endDate)}</strong></div></div></section>
    <section class="record-detail-layout"><div class="record-detail-main"><article class="panel"><div class="panel-header"><div><p class="eyebrow">AGREEMENT DETAILS</p><h2>Equipment and assignment</h2><p>The equipment, responsible department, and supplier attached to this agreement.</p></div></div><dl class="detail-list">${detail(`Equipment`, $(agreement.equipment))}${detail(`Model`, $(agreement.model))}${detail(`Serial number`, $(agreement.serial))}${detail(`Status`, Ib(agreement.status))}${detail(`Department`, $(agreement.department))}${detail(`Supplier`, $(agreement.supplier))}${detail(`Contact number`, $(agreement.contact || `—`))}</dl></article><article class="panel"><div class="panel-header"><div><p class="eyebrow">AGREEMENT TERM</p><h2>Coverage dates</h2><p>The recorded start and end of this equipment arrangement.</p></div></div><dl class="detail-list compact-detail-list">${detail(`Start date`, Eb(agreement.startDate))}${detail(`End date`, Eb(agreement.endDate))}</dl></article></div><aside class="record-detail-aside"><article class="panel"><div class="panel-header"><div><p class="eyebrow">WORKFLOW</p><h2>Agreement tools</h2></div></div><div class="stack-actions"><a href="#${historyRoute}">${Ob(`history`)}<span><strong>Service history</strong><small>Review or add agreement activity</small></span></a><button type="button" data-edit>${Ob(`pencil`)}<span><strong>Edit agreement</strong><small>Update equipment, assignment, or term</small></span></button></div></article></aside></section>
    ${renderDocumentPanel(record)}`;
  document
    .querySelectorAll(`[data-edit]`)
    .forEach((button) =>
      button.addEventListener(`click`, () => yx(collection, listTitle, record)),
    );
  bindDocumentPanel(record, route, {
    collection,
    refresh: () => xx(route, !1),
    deleteMessage: `The file will be removed from browser storage and its workspace folder when access is available.`,
  });
}
function renderAgreementHistoryTable(e, t, pagination) {
  let n = t === `tieups` ? `tie-up` : `rental`,
    pageData = AMSTablePagination.paginate(e, pagination);
  return `<section class="panel table-panel agreement-history-panel mobile-card-table"><div class="panel-header"><div><p class="eyebrow">SERVICE TIMELINE</p><h2>Recorded activity</h2><p>${e.length} histor${e.length === 1 ? `y entry` : `y entries`} for this ${n} agreement.</p></div><span class="history-count">${e.length}</span></div><div class="table-scroll" tabindex="0" aria-label="${n} agreement history"><table class="data-table agreement-history-table"><thead><tr><th>Report No.</th><th>Post Date</th><th>Service Date</th><th>Particulars</th><th>Type</th><th>Username</th></tr></thead><tbody>${
    pageData.rows
      .map(
        (e) =>
          `<tr data-record-id="${$(e.id)}"><td class="primary-cell" data-label="Report No.">${$(e.reportNo || e.documentRef || `—`)}</td><td data-label="Post Date">${Eb(e.postDate || e.timestamp, !0)}</td><td data-label="Service Date">${e.serviceDate ? Eb(e.serviceDate) : `—`}</td><td class="agreement-particulars-cell" data-label="Particulars">${$(e.particulars || e.notes || e.noteComment || e.description || `—`)}</td><td data-label="Type">${$(e.serviceType || e.eventType || `Update`)}</td><td data-label="Username">${$(e.username || e.user || `—`)}</td></tr>`,
      )
      .join(``) ||
    `<tr class="empty-table-row"><td colspan="6">${Lb(`No ${n} history entries`, `Use Add history entry to record ${n} activity.`, `history`)}</td></tr>`
  }</tbody></table></div><footer class="table-footer table-pagination" data-agreement-history-pagination></footer></section>`;
}

function renderAssetDetails(route) {
  let requestedId = route.get(`id`),
    record = requestedId ? S.get(`assets`, requestedId) : S.list(`assets`)[0];
  if (!record) {
    document.querySelector(`#app-main`).innerHTML =
      ax(`Asset not found`, `The requested asset is no longer available.`) +
      Lb(
        `Missing asset`,
        `Return to the asset registry to choose another record.`,
        `package-x`,
      );
    return;
  }
  let asset = cx(record),
    detail = (label, value) =>
      `<div><dt>${$(label)}</dt><dd>${value}</dd></div>`,
    canManageAssets = hasPermission(`assets.manage`),
    actions = `<a class="button secondary" href="#barcode?id=${asset.id}">${Ob(`barcode`)} Barcode</a>${canManageAssets ? `<button class="button primary" data-edit>${Ob(`pencil`)} Edit asset</button>` : ``}`;

  document.querySelector(`#app-main`).innerHTML =
    `${ax(asset.assetId, `${asset.equipment} · ${asset.model}`, actions)}
    <section class="detail-hero" aria-label="Asset summary"><div><span class="equipment-icon">${Ob(`stethoscope`)}</span><div><p>${$(asset.category)}</p><h2>${$(asset.equipment)}</h2><span>${Ib(asset.status)}</span></div></div><div class="detail-hero-stats"><div><span>Purchase price</span><strong>${Tb(asset.value)}</strong></div><div><span>Purchase date</span><strong>${Eb(asset.purchaseDate)}</strong></div><div><span>Next PMS</span><strong>${Eb(asset.nextPms)}</strong></div><div><span>Risk level</span><strong>${renderRiskBadge(asset.risk)}</strong></div></div></section>
    <section class="record-detail-layout"><div class="record-detail-main">
      <article class="panel"><div class="panel-header"><div><p class="eyebrow">IDENTITY</p><h2>Equipment information</h2><p>Primary identifiers and classification for this asset.</p></div></div><dl class="detail-list">${detail(`Asset custodian`, $(asset.custodian))}${detail(`Asset ID`, $(asset.assetId))}${detail(`Bizbox code`, $(asset.bizboxCode || `—`))}${detail(`Serial number`, $(asset.serial))}${detail(`Equipment`, $(asset.equipment))}${detail(`Model`, $(asset.model))}${detail(`Category`, $(asset.category))}${detail(`Status`, Ib(asset.status))}</dl></article>
      <article class="panel"><div class="panel-header"><div><p class="eyebrow">ASSIGNMENT AND LIFECYCLE</p><h2>Ownership and procurement</h2><p>Department assignment, supplier, purchase, warranty, and expected service life.</p></div></div><dl class="detail-list">${detail(`Department`, $(asset.department))}${detail(`Supplier`, $(asset.supplier))}${detail(`Purchase date`, Eb(asset.purchaseDate))}${detail(`Purchase price`, Tb(asset.value))}${detail(`End of warranty`, Eb(asset.endOfWarranty))}${detail(`Expected life`, asset.expectedLifeMonths ? `${$(asset.expectedLifeMonths)} months` : `—`)}${detail(`Risk level`, renderRiskBadge(asset.risk))}</dl></article>
      <article class="panel"><div class="panel-header"><div><p class="eyebrow">PREVENTIVE MAINTENANCE</p><h2>Service schedule</h2><p>Assigned provider and the current preventive-maintenance cycle.</p></div></div><dl class="detail-list compact-detail-list">${detail(`PMS provider`, $(asset.provider))}${detail(`PMS frequency`, $(asset.pmsFrequency === `monthly` ? `Monthly` : asset.pmsFrequency === `quarterly` ? `Quarterly` : asset.pmsFrequency === `trice-yearly` ? `Trice a year` : `Twice a year`))}${detail(`Last PMS`, Eb(asset.lastPms))}${detail(`Next PMS`, Eb(asset.nextPms))}</dl></article>
    </div><aside class="record-detail-aside"><article class="panel"><div class="panel-header"><div><p class="eyebrow">WORKFLOW</p><h2>Asset tools</h2><p>Continue with this equipment record.</p></div></div><div class="stack-actions"><a href="#asset-history?id=${asset.id}">${Ob(`history`)}<span><strong>Activity history</strong><small>Review maintenance and recorded changes</small></span></a><a href="#barcode?id=${asset.id}">${Ob(`scan-barcode`)}<span><strong>Barcode label</strong><small>Preview the asset identification label</small></span></a>${canManageAssets ? `<button type="button" data-edit-aside>${Ob(`pencil`)}<span><strong>Edit asset</strong><small>Update identity, assignment, or maintenance</small></span></button><button type="button" data-delete>${Ob(`trash-2`)}<span><strong>Delete asset</strong><small>Hide this record while retaining its data</small></span></button>` : ``}</div></article></aside></section>
    ${renderDocumentPanel(asset)}`;
  document
    .querySelector(`[data-edit]`)
    ?.addEventListener(`click`, () => _x(S.get(`assets`, asset.id)));
  document
    .querySelector(`[data-edit-aside]`)
    ?.addEventListener(`click`, () => _x(S.get(`assets`, asset.id)));
  document.querySelector(`[data-delete]`)?.addEventListener(`click`, () =>
    Nb({
      title: `Delete asset?`,
      message: `The asset will be hidden from the website but retained in the database.`,
      onConfirm: () => {
        S.remove(`assets`, asset.id, {
          module: `Asset Registry`,
          label: `Asset`,
        });
        S.waitForSave().finally(() => refreshPmsNotifications());
        kb(`Asset deleted and hidden from the website.`);
        qb(`asset-list`);
      },
    }),
  );
  bindDocumentPanel(asset, route, {
    refresh: () => renderAssetDetails(route),
    logFileAccess: !0,
  });
}
function renderAssetHistory(e) {
  let requestedId = e.get(`id`),
    record = requestedId ? S.get(`assets`, requestedId) : S.list(`assets`)[0];
  if (!record) {
    qb(`asset-list`, !0);
    return;
  }
  let t = cx(record),
    n = sortActivitiesNewestFirst(
      S.list(`audits`).filter(
        (e) => e.entityId === t.id || e.entityId === t.assetId,
      ),
    ),
    pagination = AMSTablePagination.createState(`asset-history-${t.id}`),
    r = hasPermission(`assets.manage`) || hasPermission(`pms.manage`),
    i = `<a class="button secondary" href="#asset-details?id=${t.id}">${Ob(`eye`)} View details</a>${r ? `<button class="button primary" type="button" data-add-history-entry>${Ob(`plus`)} Add history entry</button>` : ``}`,
    main = document.querySelector(`#app-main`),
    renderHistory = () => {
      let pageData = AMSTablePagination.paginate(n, pagination),
        host = main.querySelector(`[data-asset-history-host]`);
      host.innerHTML = renderAssetHistoryTable(n, pagination);
      AMSTablePagination.mount(
        host.querySelector(`[data-asset-history-pagination]`),
        pageData,
        pagination,
        renderHistory,
        { label: `history entries` },
      );
      host.querySelectorAll(`[data-view-asset-history]`).forEach((button) =>
        button.addEventListener(`click`, () => {
          let activity = S.get(`audits`, button.dataset.viewAssetHistory);
          activity && showAssetHistoryDetailsModal(activity, t);
        }),
      );
      Db(host);
    };
  main.innerHTML = `${ax(`Asset history`, `A chronological service and audit record for ${t.assetId}.`, i)}<section class="history-summary" aria-label="${$(t.equipment)} asset summary"><span class="equipment-icon">${Ob(`history`)}</span><div><p class="eyebrow">ASSET RECORD</p><h2>${$(t.equipment)}</h2><p>${$(t.model)} · ${$(t.department)}</p></div><span>${Ib(t.status)}</span></section><div data-asset-history-host></div>`;
  main
    .querySelector(`[data-add-history-entry]`)
    ?.addEventListener(`click`, () => showAssetHistoryEntryModal(t, e));
  renderHistory();
}
function renderAssetHistoryTable(e, pagination) {
  let pageData = AMSTablePagination.paginate(e, pagination);
  return `<section class="panel table-panel asset-history-panel mobile-card-table"><div class="panel-header"><div><p class="eyebrow">SERVICE TIMELINE</p><h2>Recorded activity</h2><p>${e.length} histor${e.length === 1 ? `y entry` : `y entries`} for this asset.</p></div><span class="history-count">${e.length}</span></div><div class="table-scroll" tabindex="0" aria-label="Asset history entries"><table class="data-table asset-history-table"><thead><tr><th>Post Date</th><th>Service Date</th><th>Type</th><th>Note/Comments</th><th>Username</th><th class="actions-column">Actions</th></tr></thead><tbody>${
    pageData.rows
      .map(
        (e) =>
          `<tr data-record-id="${$(e.id)}"><td data-label="Post Date">${Eb(e.timestamp, !0)}</td><td data-label="Service Date">${e.serviceDate ? Eb(e.serviceDate) : `—`}</td><td data-label="Type">${$(e.serviceType || e.eventType || `Update`)}</td><td class="asset-history-note-cell primary-cell" data-label="Note/Comments">${$(e.notes || e.noteComment || e.description || `—`)}</td><td data-label="Username">${$(e.username || e.user || `—`)}</td><td data-label="Actions"><div class="row-actions"><button class="icon-button" type="button" data-view-asset-history="${$(e.id)}" aria-label="View asset history entry" title="View history entry">${Ob(`eye`)}</button></div></td></tr>`,
      )
      .join(``) ||
    `<tr class="empty-table-row"><td colspan="6">${Lb(`No asset history entries`, `Use Add history entry to record service activity.`, `history`)}</td></tr>`
  }</tbody></table></div><footer class="table-footer table-pagination" data-asset-history-pagination></footer></section>`;
}
function showAssetHistoryDetailsModal(e, t) {
  let n = e.entryType === `asset-service`,
    r = [
      [`Post Date`, Eb(e.timestamp, !0)],
      [`Service Date`, e.serviceDate ? Eb(e.serviceDate) : `—`],
      [`Type`, $(e.serviceType || e.eventType || `Update`)],
      [`Note/Comments`, $(e.notes || e.noteComment || e.description || `—`)],
      [`Biomed Ref`, $(e.biomedRef || `—`)],
      [`Docu Ref`, $(e.documentRef || `—`)],
      [`Part Cost`, n ? Tb(Number(e.partCost) || 0) : `—`],
      [`Labor Cost`, n ? Tb(Number(e.laborCost) || 0) : `—`],
      [`Username`, $(e.username || e.user || `—`)],
    ];
  Mb({
    title: e.serviceType || e.eventType || `Asset history entry`,
    description: `${t.assetId} · ${Eb(e.timestamp, !0)}`,
    content: `<dl class="detail-list">${r.map(([e, t]) => `<div><dt>${e}</dt><dd>${t}</dd></div>`).join(``)}</dl>`,
    onConfirm: null,
    cancelText: `Close`,
  });
}
function showAssetHistoryEntryModal(e, t) {
  if (!(hasPermission(`assets.manage`) || hasPermission(`pms.manage`)))
    return kb(
      `You do not have permission to add asset history entries.`,
      `error`,
    );
  let n = [
      { value: `Preventive Maintenance`, label: `Preventive Maintenance` },
      { value: `Corrective Repair`, label: `Corrective Repair` },
      { value: `Inspection`, label: `Inspection` },
      { value: `Calibration`, label: `Calibration` },
      { value: `Installation`, label: `Installation` },
      { value: `Breakdown or Incident`, label: `Breakdown or Incident` },
      { value: `Transfer or Reassignment`, label: `Transfer or Reassignment` },
      { value: `Other Service`, label: `Other Service` },
    ],
    r = new Date().toISOString().slice(0, 10);
  Mb({
    title: `Add asset history entry`,
    description: `${e.assetId} · ${e.equipment}`,
    size: `large`,
    confirmText: `Save entry`,
    content: `<form id="asset-history-entry-form" class="form-grid workflow-form">
      <fieldset class="workflow-form-section"><legend><span class="workflow-section-icon">${Ob(`wrench`)}</span><span><strong>Service details</strong><small>Record when the work occurred and the type of activity completed.</small></span></legend><div class="workflow-section-grid">
        ${Pb({ label: `Service date`, name: `serviceDate`, type: `date`, value: r, max: r, required: !0 })}
        ${Pb({ label: `Service type`, name: `serviceType`, options: n, required: !0 })}
        <label class="field full"><span>Note or comment *</span><textarea name="notes" rows="5" maxlength="1200" placeholder="Describe the work performed, finding, issue, or current condition." required></textarea><small class="field-help">Record enough detail for future maintenance and audit review.</small></label>
      </div></fieldset>
      <fieldset class="workflow-form-section"><legend><span class="workflow-section-icon">${Ob(`file-text`)}</span><span><strong>References and cost</strong><small>Add optional supporting references and service costs.</small></span></legend><div class="workflow-section-grid">
        ${Pb({ label: `Biomed reference`, name: `biomedRef`, placeholder: `Optional work order or biomed reference` })}
        ${Pb({ label: `Document reference`, name: `documentRef`, placeholder: `Optional report, invoice, or certificate` })}
        <label class="field"><span>Part cost</span><input name="partCost" type="number" value="0" min="0" step="0.01" inputmode="decimal"></label>
        <label class="field"><span>Labor cost</span><input name="laborCost" type="number" value="0" min="0" step="0.01" inputmode="decimal"></label>
      </div></fieldset>
    </form>`,
    onConfirm: async (l) => {
      if (!(hasPermission(`assets.manage`) || hasPermission(`pms.manage`)))
        throw Error(`You do not have permission to add asset history entries.`);
      let d = l.querySelector(`#asset-history-entry-form`);
      if (!d.reportValidity()) return !1;
      let i = Fb(d),
        a = Number(i.partCost || 0),
        o = Number(i.laborCost || 0),
        c = String(i.notes || ``).trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(i.serviceDate) || i.serviceDate > r)
        throw Error(`Choose a valid service date that is not in the future.`);
      if (!n.some((e) => e.value === i.serviceType))
        throw Error(`Choose a valid service type.`);
      if (![a, o].every((e) => Number.isFinite(e) && e >= 0))
        throw Error(`Part and labor costs must be zero or a positive amount.`);
      if (!c) throw Error(`Enter a note or comment for this history entry.`);
      await S.saveHistoryEntry(`asset`, e.id, {
        serviceDate: i.serviceDate,
        serviceType: i.serviceType,
        biomedRef: String(i.biomedRef || ``).trim(),
        documentRef: String(i.documentRef || ``).trim(),
        partCost: a,
        laborCost: o,
        notes: c,
      });
      markHistoryEntrySaved();
      if (i.serviceType === `Preventive Maintenance`)
        await refreshPmsNotifications();
      kb(`History entry added for ${e.assetId}.`);
      renderAssetHistory(t);
    },
  });
}
function showStructuredAgreementHistoryEntryModal(e, t, g) {
  let agreementLabel = g === `tieups` ? `Tie-up` : `Rental`,
    agreementName = agreementLabel.toLowerCase(),
    reportPrefix = g === `tieups` ? `TUP` : `RNT`;
  if (!hasPermission(`agreements.manage`))
    return kb(
      `You do not have permission to add ${agreementName} history entries.`,
      `error`,
    );
  let n = [
      { value: `Preventive Maintenance`, label: `Preventive Maintenance` },
      { value: `Corrective Repair`, label: `Corrective Repair` },
      { value: `Inspection`, label: `Inspection` },
      { value: `Calibration`, label: `Calibration` },
      { value: `Installation`, label: `Installation` },
      { value: `Breakdown or Incident`, label: `Breakdown or Incident` },
      { value: `Transfer or Reassignment`, label: `Transfer or Reassignment` },
      { value: `Other Service`, label: `Other Service` },
    ],
    r = new Date().toISOString().slice(0, 10),
    i = currentSignedInUser(),
    a = new Set(
      S.list(`audits`)
        .filter((e) => e.reportNo)
        .map((e) => String(e.reportNo).toUpperCase()),
    ),
    o = 1;
  while (
    a.has(
      `${reportPrefix}-${new Date().getFullYear()}-${String(o).padStart(4, `0`)}`,
    )
  )
    o += 1;
  let s = `${reportPrefix}-${new Date().getFullYear()}-${String(o).padStart(4, `0`)}`;
  Mb({
    title: `Add ${agreementName} history entry`,
    description: `${e.serial} · ${e.equipment}`,
    size: `large`,
    confirmText: `Save entry`,
    content: `<form id="structured-agreement-history-entry-form" class="form-grid workflow-form">
      <fieldset class="workflow-form-section"><legend><span class="workflow-section-icon">${Ob(`file-text`)}</span><span><strong>Report identity</strong><small>Confirm the report number and system-recorded authorship.</small></span></legend><div class="workflow-section-grid">
        ${Pb({ label: `Report No.`, name: `reportNo`, value: s, required: !0, placeholder: `Enter the ${agreementName} report number` })}
        <label class="field system-generated-field"><span>Post Date <em>Automatic</em></span><input name="postDate" type="date" value="${$(r)}" readonly aria-readonly="true"><small class="field-help system-generated-help">Recorded automatically when this entry is saved.</small></label>
        <label class="field system-generated-field full"><span>Username <em>Automatic</em></span><input name="username" type="text" value="${$(i?.username || `user`)}" readonly aria-readonly="true"><small class="field-help system-generated-help">Uses the account currently signed in.</small></label>
      </div></fieldset>
      <fieldset class="workflow-form-section"><legend><span class="workflow-section-icon">${Ob(`wrench`)}</span><span><strong>Service activity</strong><small>Describe the work and when it was performed.</small></span></legend><div class="workflow-section-grid">
        ${Pb({ label: `Service Date`, name: `serviceDate`, type: `date`, value: r, max: r, required: !0 })}
        ${Pb({ label: `Type`, name: `serviceType`, options: n, required: !0 })}
        <label class="field full"><span>Particulars *</span><textarea name="particulars" rows="5" maxlength="1200" placeholder="Describe the ${agreementName} service, finding, issue, or action taken." required></textarea><small class="field-help">Enter the complete details that should appear in ${agreementLabel} History.</small></label>
      </div></fieldset>
    </form>`,
    onConfirm: async (l) => {
      if (!hasPermission(`agreements.manage`))
        throw Error(
          `You do not have permission to add ${agreementName} history entries.`,
        );
      let d = l.querySelector(`#structured-agreement-history-entry-form`);
      if (!d.reportValidity()) return !1;
      let u = Fb(d),
        h = String(u.reportNo || ``).trim(),
        f = String(u.particulars || ``).trim();
      if (!h) throw Error(`Enter a report number.`);
      if (
        S.list(`audits`).some(
          (e) =>
            e.reportNo &&
            String(e.reportNo).trim().toLowerCase() === h.toLowerCase(),
        )
      )
        throw Error(`That report number is already in use.`);
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(u.serviceDate) ||
        Number.isNaN(new Date(`${u.serviceDate}T00:00:00`).getTime()) ||
        u.serviceDate > r
      )
        throw Error(`Choose a valid service date that is not in the future.`);
      if (!n.some((e) => e.value === u.serviceType))
        throw Error(`Choose a valid type.`);
      if (!f) throw Error(`Enter the particulars for this history entry.`);
      await S.saveHistoryEntry(g === `tieups` ? `tieup` : `rental`, e.id, {
        reportNo: h,
        serviceDate: u.serviceDate,
        serviceType: u.serviceType,
        particulars: f,
      });
      markHistoryEntrySaved();
      kb(`${agreementLabel} history entry ${h} added.`);
      xx(t, !0);
    },
  });
}
function renderAssetBarcode(e) {
  let requestedId = e.get(`id`),
    record = requestedId ? S.get(`assets`, requestedId) : S.list(`assets`)[0];
  if (!record) {
    qb(`asset-list`, !0);
    return;
  }
  let t = cx(record),
    n = hasPermission(`reports.view`)
      ? `<button class="button secondary" type="button" data-download-pdf>${Ob(`file-text`)} Download PDF</button><button class="button secondary" type="button" data-download-png>${Ob(`image`)} Download PNG</button><button class="button primary" type="button" data-print>${Ob(`printer`)} Print label</button>`
      : ``;
  document.querySelector(`#app-main`).innerHTML =
    `${ax(`Asset barcode`, `Preview the identification label for ${t.assetId}.`, n)}
      <section class="barcode-workflow-summary" aria-label="Barcode label details"><span>${Ob(`barcode`)}</span><div><p class="eyebrow">LABEL READY</p><h2>${$(t.assetId)}</h2><p>${$(t.equipment)} · ${$(t.department)}</p></div><dl><div><dt>Output</dt><dd>1024 × 768 px</dd></div><div><dt>Formats</dt><dd>Print, PDF, PNG</dd></div></dl></section>
      <section class="panel barcode-panel"><div class="panel-header"><div><p class="eyebrow">PRINT PREVIEW</p><h2>Asset identification label</h2><p>The same high-resolution label is used for print and file exports.</p></div><span class="panel-icon">${Ob(`printer`)}</span></div><div class="barcode-stage"><article class="barcode-label barcode-label-canvas-host" id="print-label" aria-label="Print label preview for ${$(t.assetId)}" aria-busy="true">
        <div class="barcode-label-loading">Preparing label preview…</div>
      </article></div></section>`;
  let r = createAssetBarcodeCanvas(t)
    .then((e) => {
      let n = document.querySelector(`#print-label`);
      return (
        (e.className = `barcode-label-canvas`),
        e.setAttribute(`role`, `img`),
        e.setAttribute(`aria-label`, `Barcode label for ${t.assetId}`),
        n?.replaceChildren(e),
        n?.setAttribute(`aria-busy`, `false`),
        e
      );
    })
    .catch((e) => {
      let t = document.querySelector(`#print-label`);
      return (
        t?.setAttribute(`aria-busy`, `false`),
        t?.classList.add(`barcode-label-error`),
        t?.replaceChildren(
          Object.assign(document.createElement(`p`), {
            textContent: e.message || `The label preview could not be created.`,
          }),
        ),
        null
      );
    });
  (document
    .querySelector(`[data-download-png]`)
    ?.addEventListener(`click`, async (e) => {
      let n = e.currentTarget;
      try {
        ((n.disabled = !0),
          n.setAttribute(`aria-busy`, `true`),
          await showAssetBarcodeSavePreview(t, `png`));
      } catch (e) {
        kb(e.message || `The PNG preview could not be created.`, `error`);
      } finally {
        ((n.disabled = !1), n.removeAttribute(`aria-busy`));
      }
    }),
    document
      .querySelector(`[data-download-pdf]`)
      ?.addEventListener(`click`, async (e) => {
        let n = e.currentTarget;
        try {
          ((n.disabled = !0),
            n.setAttribute(`aria-busy`, `true`),
            await showAssetBarcodeSavePreview(t, `pdf`));
        } catch (e) {
          kb(e.message || `The PDF preview could not be created.`, `error`);
        } finally {
          ((n.disabled = !1), n.removeAttribute(`aria-busy`));
        }
      }),
    document
      .querySelector(`[data-print]`)
      ?.addEventListener(`click`, async (e) => {
        let n = e.currentTarget;
        ((n.disabled = !0), n.setAttribute(`aria-busy`, `true`));
        let i = await r;
        if (!i)
          return (
            (n.disabled = !1),
            n.removeAttribute(`aria-busy`),
            kb(`The Print Label preview is not available.`, `error`)
          );
        let a = document.title,
          o = () => {
            ((document.title = a),
              (n.disabled = !1),
              n.removeAttribute(`aria-busy`));
          };
        (S.log(`PRINTED`, `Barcode`, `Barcode printed for ${t.assetId}`, t.id),
          (document.title = `${t.assetId}-Print-Label`),
          window.addEventListener(`afterprint`, o, { once: !0 }),
          window.print(),
          setTimeout(o, 1500));
      }));
}
