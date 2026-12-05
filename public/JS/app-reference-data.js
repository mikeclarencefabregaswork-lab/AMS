/**
 * Reference-data and database setup pages.
 * Split from the original monolithic application bundle; load order is defined in app.php.
 */
var dx = {
  "asset-status": {
    collection: `statuses`,
    title: `Asset Status`,
    subtitle: `Define lifecycle states used across every equipment record.`,
    icon: `circle-dot`,
    fields: [{ name: `name`, label: `Status name`, required: !0 }],
  },
  category: {
    collection: `categories`,
    title: `Categories`,
    subtitle: `Organize equipment into consistent reporting groups.`,
    icon: `boxes`,
    fields: [{ name: `name`, label: `Category name`, required: !0 }],
  },
  "pms-provider": {
    collection: `providers`,
    title: `PMS Providers`,
    subtitle: `Maintain preventive maintenance service providers.`,
    icon: `wrench`,
    fields: [{ name: `name`, label: `Provider name`, required: !0 }],
  },
  "risk-code": {
    collection: `riskCodes`,
    title: `Risk Codes`,
    subtitle: `Maintain equipment clinical risk classifications.`,
    icon: `shield-alert`,
    fields: [{ name: `name`, label: `Risk classification`, required: !0 }],
  },
  manufacturer: {
    collection: `manufacturers`,
    title: `Manufacturers`,
    subtitle: `Manage equipment manufacturer reference data.`,
    icon: `factory`,
    fields: [
      {
        name: `manufacturerNumber`,
        label: `Manufacturer ID`,
        type: `number`,
        min: `1`,
        required: !0,
        readonly: !0,
        automaticNumber: !0,
        help: `Generated automatically and kept unique.`,
      },
      { name: `name`, label: `Manufacturer name`, required: !0 },
    ],
  },
  supplier: {
    collection: `suppliers`,
    title: `Suppliers`,
    subtitle: `Manage supplier contacts and company information.`,
    icon: `truck`,
    fields: [
      {
        name: `supplierId`,
        label: `Supplier ID`,
        required: !0,
        unique: !0,
        placeholder: `Enter the supplier's assigned ID`,
        help: `Enter the supplier's respective ID. This value is not generated automatically.`,
      },
      { name: `name`, label: `Company name`, required: !0 },
      { name: `address`, label: `Address` },
      { name: `phone`, label: `Contact number` },
      { name: `email`, label: `Email`, type: `email` },
    ],
  },
  department: {
    collection: `departments`,
    title: `Departments`,
    subtitle: `Manage hospital departments and warehouse codes.`,
    icon: `building-2`,
    fields: [
      { name: `name`, label: `Department name`, required: !0 },
      { name: `code`, label: `Department code`, required: !0 },
      { name: `warehouseCode`, label: `Warehouse code`, required: !0 },
    ],
  },
  ecri: {
    collection: `ecri`,
    title: `ECRI Classifications`,
    subtitle: `Maintain equipment classifications and their asset class.`,
    icon: `book-marked`,
    fields: [
      { name: `code`, label: `ECRI code`, required: !0 },
      { name: `name`, label: `Equipment classification`, required: !0 },
      {
        name: `categoryId`,
        label: `Asset class`,
        required: !0,
        options: `categories`,
      },
    ],
  },
};
function nextManufacturerNumber() {
  let e = S.snapshot(),
    t = S.list(`manufacturers`).reduce(
      (e, t) => Math.max(e, Number(t.manufacturerNumber) || 0),
      0,
    );
  return Math.max(Number(e.manufacturerIdSequence) || 0, t) + 1;
}
function renderReferenceCellValue(e, t, n, r) {
  let i = n.options ? r[n.options]?.get(t[n.name]) : t[n.name];
  if (e.collection === `statuses` && n.name === `name`) return Ib(i || `—`);
  return $(i || `—`);
}
function fx(e) {
  let t = document.querySelector(`#app-main`),
    n = ``,
    pagination = AMSTablePagination.createState(`reference-${e.collection}`),
    r = () => {
      let database = S.snapshot(),
        i = database[e.collection] || [],
        optionMaps = Object.fromEntries(
          [
            ...new Set(e.fields.map((field) => field.options).filter(Boolean)),
          ].map((collection) => [
            collection,
            new Map(
              (database[collection] || []).map((record) => [
                record.id,
                record.name || `—`,
              ]),
            ),
          ]),
        ),
        a = i.filter((e) =>
          Object.values(e).some((e) => String(e).toLowerCase().includes(n)),
        ),
        pageData = AMSTablePagination.paginate(a, pagination);
      ((t.innerHTML = `${ax(e.title, e.subtitle, `<button class="button primary" type="button" data-add>${Ob(`plus`)} Add record</button>`)}<section class="panel table-panel mobile-card-table reference-table-panel"><div class="table-toolbar"><label class="search-control">${Ob(`search`)}<input type="search" value="${$(n)}" placeholder="Search ${$(e.title.toLowerCase())}" aria-label="Search ${$(e.title.toLowerCase())}"></label><span class="table-result-count" aria-live="polite">${a.length} of ${i.length} records</span></div><div class="table-scroll" tabindex="0" aria-label="${$(e.title)} records"><table class="data-table reference-data-table"><thead><tr>${e.fields.map((e) => `<th>${$(e.label)}</th>`).join(``)}<th class="actions-column">Actions</th></tr></thead><tbody>${pageData.rows.map((t) => `<tr data-record-id="${$(t.id)}">${e.fields.map((field, index) => `<td class="${index === 0 ? `primary-cell` : ``}" data-label="${$(field.label)}">${renderReferenceCellValue(e, t, field, optionMaps)}</td>`).join(``)}<td data-label="Actions"><div class="row-actions"><button type="button" class="icon-button" data-edit="${t.id}" aria-label="Edit ${$(t.name || t.code)}">${Ob(`pencil`)}</button><button type="button" class="icon-button danger-text" data-delete="${t.id}" aria-label="Delete ${$(t.name || t.code)}">${Ob(`trash-2`)}</button></div></td></tr>`).join(``) || `<tr class="empty-table-row"><td colspan="${e.fields.length + 1}">${Lb(`No matching records`, `Try a different search term.`, `search-x`)}</td></tr>`}</tbody></table></div><footer class="table-footer table-pagination" data-reference-pagination></footer></section>`),
        AMSTablePagination.mount(
          t.querySelector(`[data-reference-pagination]`),
          pageData,
          pagination,
          r,
          { label: `records` },
        ),
        t.querySelector(`[data-add]`).addEventListener(`click`, () => px(e)),
        t.querySelector(`input[type=search]`).addEventListener(`input`, (e) => {
          ((n = e.target.value.toLowerCase().trim()),
            AMSTablePagination.reset(pagination),
            r());
        }),
        t
          .querySelectorAll(`[data-edit]`)
          .forEach((t) =>
            t.addEventListener(`click`, () =>
              px(e, S.get(e.collection, t.dataset.edit)),
            ),
          ),
        t.querySelectorAll(`[data-delete]`).forEach((t) =>
          t.addEventListener(`click`, () =>
            Nb({
              title: `Delete record?`,
              message: `This permanently removes the reference value. Values used by existing records are protected.`,
              onConfirm: async () => {
                (await S.remove(e.collection, t.dataset.delete, {
                  module: e.title,
                  label: `Reference record`,
                }),
                  kb(`Record deleted.`),
                  r());
              },
            }),
          ),
        ),
        Db(t));
    };
  r();
}
function px(e, t = null) {
  let n = `<form id="reference-form" class="form-grid">${e.fields.map((e) => Pb({ ...e, value: t?.[e.name] ?? (e.automaticNumber ? nextManufacturerNumber() : ``), options: e.options ? sx(e.options) : null })).join(``)}</form>`;
  Mb({
    title: t ? `Edit ${e.title}` : `Add ${e.title}`,
    description: `Required fields are marked with an asterisk.`,
    content: n,
    confirmText: t ? `Save changes` : `Create record`,
    editForm: t ? `#reference-form` : null,
    onConfirm: async (n) => {
      let r = n.querySelector(`#reference-form`);
      if (!r.reportValidity()) return !1;
      let i = Fb(r);
      e.collection === `manufacturers` &&
        (i.manufacturerNumber = Number(i.manufacturerNumber));
      e.collection === `suppliers` &&
        (i.supplierId = String(i.supplierId || ``).trim());
      e.collection === `ecri` &&
        (i.assetClass = S.resolve(`categories`, i.categoryId));
      let a = e.fields.find(
        (n) =>
          n.unique &&
          S.list(e.collection).some(
            (e) =>
              e.id !== t?.id &&
              String(e[n.name] || ``)
                .trim()
                .toLowerCase() ===
                String(i[n.name] || ``)
                  .trim()
                  .toLowerCase(),
          ),
      );
      if (a) throw Error(`${a.label} already exists.`);
      if (
        S.list(e.collection).some(
          (e) =>
            e.id !== t?.id &&
            String(e.name || e.code).toLowerCase() ===
              String(i.name || i.code).toLowerCase(),
        )
      )
        throw Error(`A record with this name or code already exists.`);
      let o = t
        ? await S.update(e.collection, t.id, i, {
            module: e.title,
            label: `Reference record`,
          })
        : await S.create(e.collection, i, {
            module: e.title,
            label: `Reference record`,
          });
      (markRecordSaved(o.id),
        kb(t ? `Changes saved.` : `Record created.`),
        Vb?.());
    },
  });
}
var mx = [
    `Asset ID`,
    `Bizbox Code`,
    `Equipment`,
    `Model`,
    `Department`,
    `Status`,
    `Next PMS`,
  ],
  hx = (e) => [
    e.assetId,
    e.bizboxCode,
    e.equipment,
    e.model,
    e.department,
    e.status,
    e.nextPms,
  ];
function $v(e, t) {
  return !e || !t || e <= t;
}
function ey(e, t = {}) {
  let n = String(t.query || ``)
    .toLowerCase()
    .trim();
  return e.filter(
    (e) =>
      (!t.categoryId || e.categoryId === t.categoryId) &&
      (!t.statusId || e.statusId === t.statusId) &&
      (!t.providerId || e.providerId === t.providerId) &&
      (!t.departmentId || e.departmentId === t.departmentId) &&
      (!t.fromDate ||
        (t.toDate ? e.nextPms >= t.fromDate : e.nextPms === t.fromDate)) &&
      (!t.toDate || e.nextPms <= t.toDate) &&
      (!n || Object.values(e).some((e) => String(e).toLowerCase().includes(n))),
  );
}
function ny(e, t) {
  let n = Number(e) || 0;
  return !t || t === `all`
    ? !0
    : t === `below-100000`
      ? n < 1e5
      : t === `100000-499999`
        ? n >= 1e5 && n < 5e5
        : t === `500000-above` && n >= 5e5;
}
function ry(e, t) {
  return {
    groups: Object.values(
      e.reduce((e, n) => {
        let r = t(n.categoryId);
        return (
          (e[r] ||= { category: r, count: 0, value: 0 }),
          (e[r].count += 1),
          (e[r].value += Number(n.value) || 0),
          e
        );
      }, {}),
    ),
    count: e.length,
    value: e.reduce((e, t) => e + (Number(t.value) || 0), 0),
  };
}
