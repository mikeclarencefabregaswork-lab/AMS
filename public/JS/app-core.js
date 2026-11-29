/**
 * Core data, authentication, storage, and barcode helpers.
 * Split from the original monolithic application bundle; load order is defined in app.php.
 */
var e = Object.create,
  t = Object.defineProperty,
  n = Object.getOwnPropertyDescriptor,
  r = Object.getOwnPropertyNames,
  i = Object.getPrototypeOf,
  a = Object.prototype.hasOwnProperty,
  o = (e, t, n) => () => {
    if (n) throw n[0];
    try {
      return (e && (t = e((e = 0))), t);
    } catch (e) {
      throw ((n = [e]), e);
    }
  },
  s = (e, t) => () => (
    t || (e((t = { exports: {} }).exports, t), (e = null)),
    t.exports
  ),
  c = (e, n) => {
    let r = {};
    for (var i in e) t(r, i, { get: e[i], enumerable: !0 });
    return (n || t(r, Symbol.toStringTag, { value: `Module` }), r);
  },
  l = (e, i, o, s) => {
    if ((i && typeof i == `object`) || typeof i == `function`)
      for (var c = r(i), l = 0, u = c.length, d; l < u; l++)
        ((d = c[l]),
          !a.call(e, d) &&
            d !== o &&
            t(e, d, {
              get: ((e) => i[e]).bind(null, d),
              enumerable: !(s = n(i, d)) || s.enumerable,
            }));
    return e;
  },
  u = (n, r, a) => (
    (a = n == null ? {} : e(i(n))),
    l(
      r || !n || !n.__esModule
        ? t(a, `default`, { value: n, enumerable: !0 })
        : a,
      n,
    )
  ),
  f = new Set(),
  p = (e) => {
    if (typeof structuredClone === `function`)
      try {
        return structuredClone(e);
      } catch {}
    return JSON.parse(JSON.stringify(e));
  },
  m = () => new Date().toISOString(),
  h = (e = `rec`) =>
    `${e}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
  g = (e, t) => t.map((t, n) => ({ id: `${e}-${n + 1}`, name: t, active: !0 }));
function sortActivitiesNewestFirst(e) {
  return [...e].sort((e, t) => {
    let n = Date.parse(t.timestamp || t.createdAt || t.updatedAt || ``) || 0,
      r = Date.parse(e.timestamp || e.createdAt || e.updatedAt || ``) || 0;
    return n - r;
  });
}
// Initial application data is loaded from MySQL by app.php.
let cachedDatabase = window.__AMS_BOOTSTRAP__ || null,
  serverSaveChain = Promise.resolve(),
  serverSaveRevision = 0;
window.amsGetCachedDatabase = () => cachedDatabase;
window.amsGetPendingSave = () => serverSaveChain;
function createEmptyServerState() {
  return {
    version: 1,
    demoDatasetVersion: `server-empty-v1`,
    userRightsVersion: `server-rights-v1`,
    schemaVersion: `AMS_v3.00`,
    assetIdSequences: { B: 0, E: 0, I: 0 },
    manufacturerIdSequence: 0,
    departmentKeyIdSequence: 0,
    supplierKeyIdSequence: 0,
    assets: [],
    rental: [],
    tieups: [],
    statuses: [],
    categories: [],
    providers: [],
    riskCodes: [],
    manufacturers: [],
    suppliers: [],
    departments: [],
    ecri: [],
    documents: [],
    users: [],
    notifications: [],
    audits: [],
  };
}
function v() {
  if (cachedDatabase) return cachedDatabase;
  if (window.__AMS_BOOTSTRAP_ERROR__) {
    console.error(window.__AMS_BOOTSTRAP_ERROR__);
  }
  cachedDatabase = window.__AMS_BOOTSTRAP__ || createEmptyServerState();
  return cachedDatabase;
}
function persistServerState(database) {
  let revision = ++serverSaveRevision,
    snapshot = p(database);
  serverSaveChain = serverSaveChain
    .catch(() => null)
    .then(async () => {
      let response = await fetch(
        `${window.__AMS_API_BASE__ || `api`}/state.php`,
        {
          method: `PUT`,
          credentials: `same-origin`,
          headers: {
            "Content-Type": `application/json`,
            "X-CSRF-Token": window.__AMS_CSRF_TOKEN__ || ``,
          },
          body: JSON.stringify({ state: snapshot, revision }),
        },
      );
      let result = await response.json().catch(() => ({}));
      if (response.status === 401) {
        location.replace(`index.php?reason=session`);
        return;
      }
      if (!response.ok || !result.ok)
        throw Error(result.error || `The database could not save this change.`);
      return result;
    })
    .catch((error) => {
      console.error(`AMS server save failed`, error);
      error.amsSaveReported = !0;
      if (typeof kb === `function`) kb(error.message, `error`);
      throw error;
    });
  return serverSaveChain;
}
function replaceCachedDatabase(database, notify = !0) {
  cachedDatabase = p(database);
  window.__AMS_BOOTSTRAP__ = cachedDatabase;
  window.amsLastPreparedDatabase = null;
  notify && f.forEach((subscriber) => subscriber());
  return cachedDatabase;
}
function y(database) {
  replaceCachedDatabase(database);
  return persistServerState(cachedDatabase);
}
async function persistNotificationRecord(notification) {
  try {
    let response = await fetch(
      `${window.__AMS_API_BASE__ || `api`}/notifications.php`,
      {
        method: `POST`,
        credentials: `same-origin`,
        keepalive: !0,
        headers: {
          "Content-Type": `application/json`,
          "X-CSRF-Token": window.__AMS_CSRF_TOKEN__ || ``,
        },
        body: JSON.stringify({ action: `create`, notification }),
      },
    );
    let result = await response.json().catch(() => ({}));
    if (response.status === 401) {
      location.replace(`index.php?reason=session`);
      return;
    }
    if (!response.ok || !result.ok)
      throw Error(result.error || `The notification could not be saved.`);
  } catch (error) {
    console.error(`AMS notification save failed`, error);
  }
}
async function persistPmsNotificationSet(notifications = []) {
  try {
    let response = await fetch(
      `${window.__AMS_API_BASE__ || `api`}/notifications.php`,
      {
        method: `POST`,
        credentials: `same-origin`,
        headers: {
          "Content-Type": `application/json`,
          "X-CSRF-Token": window.__AMS_CSRF_TOKEN__ || ``,
        },
        body: JSON.stringify({ action: `sync-pms`, notifications }),
      },
    );
    let result = await response.json().catch(() => ({}));
    if (response.status === 401) {
      location.replace(`index.php?reason=session`);
      return;
    }
    if (!response.ok || !result.ok)
      throw Error(
        result.error || `The PMS warnings could not be synchronized.`,
      );
  } catch (error) {
    console.error(`AMS PMS notification synchronization failed`, error);
  }
}
async function persistNotificationRead(ids = null) {
  try {
    let response = await fetch(
      `${window.__AMS_API_BASE__ || `api`}/notifications.php`,
      {
        method: `POST`,
        credentials: `same-origin`,
        keepalive: !0,
        headers: {
          "Content-Type": `application/json`,
          "X-CSRF-Token": window.__AMS_CSRF_TOKEN__ || ``,
        },
        body: JSON.stringify({ action: `mark-read`, ids }),
      },
    );
    let result = await response.json().catch(() => ({}));
    if (response.status === 401) {
      location.replace(`index.php?reason=session`);
      return;
    }
    if (!response.ok || !result.ok)
      throw Error(
        result.error || `The notification status could not be saved.`,
      );
  } catch (error) {
    console.error(`AMS notification read-state save failed`, error);
  }
}
async function persistAssetRecord(asset, action = `create`) {
  let response = await fetch(`${window.__AMS_API_BASE__ || `api`}/assets.php`, {
    method: `POST`,
    credentials: `same-origin`,
    headers: {
      "Content-Type": `application/json`,
      "X-CSRF-Token": window.__AMS_CSRF_TOKEN__ || ``,
    },
    body: JSON.stringify({ action, asset }),
  });
  let result = await response.json().catch(() => ({}));
  if (response.status === 401) {
    location.replace(`index.php?reason=session`);
    throw Error(`Your session has expired.`);
  }
  if (!response.ok || !result.ok)
    throw Error(result.error || `The database could not save this asset.`);
  return result;
}
async function persistHistoryEntry(source, recordId, entry) {
  let response = await fetch(
    `${window.__AMS_API_BASE__ || `api`}/history.php`,
    {
      method: `POST`,
      credentials: `same-origin`,
      headers: {
        "Content-Type": `application/json`,
        "X-CSRF-Token": window.__AMS_CSRF_TOKEN__ || ``,
      },
      body: JSON.stringify({ source, recordId, entry }),
    },
  );
  let result = await response.json().catch(() => ({}));
  if (response.status === 401) {
    location.replace(`index.php?reason=session`);
    throw Error(`Your session has expired.`);
  }
  if (!response.ok || !result.ok)
    throw Error(
      result.error || `The database could not save this history entry.`,
    );
  return result;
}

var b = {
  statuses: [`statusId`],
  categories: [`categoryId`],
  providers: [`providerId`],
  riskCodes: [`riskCodeId`],
  suppliers: [`supplierId`],
  departments: [`departmentId`],
};
var auditFieldLabels = {
    assetId: `Asset ID`,
    bizboxCode: `Bizbox Code`,
    equipment: `Equipment`,
    model: `Model`,
    serial: `Serial Number`,
    categoryId: `Category`,
    ecriCode: `ECRI Code`,
    manufacturerId: `Manufacturer`,
    departmentId: `Department`,
    location: `Location`,
    supplierId: `Supplier`,
    purchaseDate: `Purchase Date`,
    value: `Purchase Price`,
    endOfWarranty: `End of Warranty`,
    expectedLifeMonths: `Expected Life (months)`,
    riskCodeId: `Risk Code`,
    ownerCategory: `Ownership`,
    providerId: `PMS Provider`,
    custodian: `Asset Custodian`,
    statusId: `Status`,
    pmsFrequency: `PMS Frequency`,
    lastPms: `Last PMS`,
    nextPms: `Next PMS`,
    contact: `Contact Number`,
    startDate: `Start Date`,
    endDate: `End Date`,
    remarks: `Remarks`,
    name: `Name`,
    active: `Active`,
    username: `Username`,
    email: `Email`,
    role: `Role`,
    permissions: `Permissions`,
  },
  auditLookupCollections = {
    categoryId: `categories`,
    manufacturerId: `manufacturers`,
    departmentId: `departments`,
    supplierId: `suppliers`,
    riskCodeId: `riskCodes`,
    providerId: `providers`,
    statusId: `statuses`,
  },
  auditHiddenFields = new Set([
    `id`,
    `createdAt`,
    `updatedAt`,
    `isDeleted`,
    `type`,
    `pFrequency`,
    `password`,
    `passwordHash`,
    `password_hash`,
    `token`,
    `rememberToken`,
    `csrfToken`,
    `file`,
    `blob`,
    `content`,
    `data`,
  ]),
  auditPreferredFields = {
    assets: [
      `equipment`,
      `bizboxCode`,
      `serial`,
      `model`,
      `categoryId`,
      `departmentId`,
      `statusId`,
      `supplierId`,
      `location`,
      `nextPms`,
    ],
    rental: [
      `equipment`,
      `serial`,
      `model`,
      `departmentId`,
      `supplierId`,
      `statusId`,
      `startDate`,
      `endDate`,
      `contact`,
      `remarks`,
    ],
    tieups: [
      `equipment`,
      `serial`,
      `model`,
      `departmentId`,
      `supplierId`,
      `statusId`,
      `startDate`,
      `endDate`,
      `contact`,
      `remarks`,
    ],
  },
  auditCollectionLabels = {
    assets: `Asset`,
    rental: `Rental agreement`,
    tieups: `Tie-up agreement`,
    statuses: `Status`,
    categories: `Category`,
    providers: `PMS provider`,
    riskCodes: `Risk code`,
    manufacturers: `Manufacturer`,
    suppliers: `Supplier`,
    departments: `Department`,
    ecri: `ECRI record`,
    users: `User`,
  };
function auditComparableValue(value) {
  if (value === null || value === void 0 || value === ``) return ``;
  if (Array.isArray(value)) return JSON.stringify([...value].sort());
  if (typeof value === `object`) {
    try {
      return JSON.stringify(value, Object.keys(value).sort());
    } catch {
      return String(value);
    }
  }
  return String(value).trim();
}
function auditDisplayValue(database, field, value) {
  if (value === null || value === void 0 || value === ``) return `—`;
  let lookupCollection = auditLookupCollections[field];
  if (lookupCollection) {
    let lookup = (database[lookupCollection] || []).find(
      (item) => item.id === value,
    );
    if (lookup?.name) return String(lookup.name);
  }
  if (field === `active`)
    return Number(value) === 1 || value === !0 ? `Yes` : `No`;
  if (field === `permissions`) {
    let count = Array.isArray(value)
      ? value.length
      : value && typeof value === `object`
        ? Object.values(value).filter(Boolean).length
        : 0;
    return `${count} permission${count === 1 ? `` : `s`}`;
  }
  if (typeof value === `boolean`) return value ? `Yes` : `No`;
  if (Array.isArray(value)) return value.join(`, `) || `—`;
  if (typeof value === `object`) {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  let text = String(value).replace(/\s+/g, ` `).trim();
  return text.length > 180 ? `${text.slice(0, 177).trimEnd()}...` : text || `—`;
}
function auditRecordReference(collection, record = {}, options = {}) {
  let requestedLabel = String(options.label || ``).trim(),
    label =
      requestedLabel && ![`Agreement`, `Record`].includes(requestedLabel)
        ? requestedLabel
        : auditCollectionLabels[collection] || requestedLabel || `Record`,
    identifier =
      record.assetId || record.id || record.name || record.username || ``;
  if (collection === `rental` || collection === `tieups`) {
    let equipment = String(record.equipment || ``).trim(),
      serial = String(record.serial || ``).trim(),
      context = [equipment, serial ? `serial ${serial}` : ``]
        .filter(Boolean)
        .join(`, `);
    return `${label}${identifier ? ` ${identifier}` : ``}${context ? ` (${context})` : ``}`;
  }
  if (record.name && identifier === record.name)
    return `${label} “${record.name}”`;
  return `${label}${identifier ? ` ${identifier}` : ``}`;
}
function auditVisibleFields(collection, record = {}) {
  let preferred = auditPreferredFields[collection] || [],
    available = Object.keys(record).filter(
      (field) => !auditHiddenFields.has(field) && field !== `assetId`,
    );
  return [...new Set([...preferred, ...available])].filter(
    (field) =>
      Object.prototype.hasOwnProperty.call(record, field) &&
      !auditHiddenFields.has(field) &&
      field !== `assetId`,
  );
}
function buildAuditDescription(
  database,
  collection,
  action,
  before = null,
  after = null,
  options = {},
) {
  let record = after || before || {},
    reference = auditRecordReference(collection, record, options),
    verb =
      action === `CREATED`
        ? `Added`
        : action === `DELETED`
          ? `Deleted`
          : `Updated`;
  if (action === `UPDATED`) {
    let changed = [
      ...new Set([...Object.keys(before || {}), ...Object.keys(after || {})]),
    ]
      .filter((field) => !auditHiddenFields.has(field) && field !== `assetId`)
      .filter(
        (field) =>
          auditComparableValue(before?.[field]) !==
          auditComparableValue(after?.[field]),
      )
      .map((field) => {
        let label =
            auditFieldLabels[field] ||
            field
              .replace(/([A-Z])/g, ` $1`)
              .replace(/^./, (value) => value.toUpperCase()),
          oldValue = auditDisplayValue(database, field, before?.[field]),
          newValue = auditDisplayValue(database, field, after?.[field]);
        return `${label}: “${oldValue}” → “${newValue}”`;
      });
    if (!changed.length)
      return `${verb} ${reference}. No business field values changed.`;
    let shown = changed.slice(0, 12),
      remainder = changed.length - shown.length;
    return `${verb} ${reference}. Changed fields: ${shown.join(`; `)}${remainder > 0 ? `; and ${remainder} more field${remainder === 1 ? `` : `s`}` : ``}.`;
  }
  let details = auditVisibleFields(collection, record)
    .filter((field) => auditComparableValue(record[field]) !== ``)
    .slice(0, 12)
    .map((field) => {
      let label =
        auditFieldLabels[field] ||
        field
          .replace(/([A-Z])/g, ` $1`)
          .replace(/^./, (value) => value.toUpperCase());
      return `${label}: ${auditDisplayValue(database, field, record[field])}`;
    });
  return `${verb} ${reference}.${details.length ? ` ${action === `DELETED` ? `Last recorded details` : `Details`}: ${details.join(`; `)}.` : ``}`;
}
function x(e, t, n, r, i = ``, s = {}) {
  let a = E(),
    o = a ? e.users.find((e) => e.id === a.userId) : null,
    c = [`assets`, `rental`, `tieups`, `ecri`, `users`]
      .flatMap((t) => e[t] || [])
      .find((e) => e.id === i),
    l = s.departmentId || c?.departmentId || o?.departmentId || ``,
    u = e.departments?.find((e) => e.id === l),
    d = s.assetId || c?.assetId || ``,
    f =
      s.serviceType ||
      s.eventType ||
      {
        CREATED: `Added`,
        UPDATED: `Edited`,
        DELETED: `Deleted`,
        ASSIGNMENT: `Assignment`,
        PMS: `PMS`,
        STATUS: `Status Update`,
        INSPECTION: `Inspection`,
        SERVICE: `Service`,
        IMPORT: `Import`,
      }[t] ||
      t;
  (e.audits.unshift({
    ...s,
    id: h(`audit`),
    timestamp: m(),
    action: t,
    module: n,
    description: r,
    entityId: i,
    assetId: d,
    noteComment: s.notes || s.noteComment || r || `—`,
    eventType: f,
    auditSource:
      s.auditSource ||
      (d
        ? s.entryType === `asset-service`
          ? `asset-history`
          : `asset-list`
        : ``),
    userId: o?.id || ``,
    user: o?.name || e.users[0]?.name || `AMS User`,
    username: o?.username || e.users[0]?.username || `user`,
    departmentId: l,
    department: u?.name || `Unassigned`,
  }),
    (e.audits = e.audits.slice(0, 500)));
}
var S = {
    list(e, n = {}) {
      let t = p(v()[e] || []);
      if (!n.includeDeleted && [`assets`, `rental`, `tieups`].includes(e))
        t = t.filter((e) => Number(e.isDeleted) !== 1);
      return e === `audits`
        ? t.sort(
            (e, t) =>
              new Date(t.timestamp).getTime() - new Date(e.timestamp).getTime(),
          )
        : e === `notifications`
          ? t.sort(
              (e, t) =>
                new Date(t.createdAt || 0).getTime() -
                new Date(e.createdAt || 0).getTime(),
            )
          : t;
    },
    get(e, t, n = {}) {
      let r = (v()[e] || []).find((e) => e.id === t) || null;
      return p(
        r &&
          (n.includeDeleted ||
            ![`assets`, `rental`, `tieups`].includes(e) ||
            Number(r.isDeleted) !== 1)
          ? r
          : null,
      );
    },
    snapshot() {
      return p(v());
    },
    resolve(e, t) {
      return v()[e]?.find((e) => e.id === t)?.name || `—`;
    },
    create(e, t, n = {}) {
      let r = p(v());
      if (!Array.isArray(r[e])) throw Error(`Unknown collection: ${e}`);
      let i = {
        ...t,
        id:
          e === `assets`
            ? t.assetId || t.id || h(e.slice(0, 4))
            : t.id || h(e.slice(0, 4)),
        createdAt: t.createdAt || m(),
      };
      e === `assets` && (i.assetId = i.id);
      [`assets`, `rental`, `tieups`].includes(e) &&
        (i.isDeleted = Number(t.isDeleted) === 1 ? 1 : 0);
      if (e === `notifications`) {
        if (!String(i.id || ``).startsWith(`pms-`))
          throw Error(
            `Only PMS warnings may be stored in the notification center.`,
          );
        r[e] = [i, ...r[e]]
          .sort(
            (e, t) =>
              new Date(t.createdAt || 0).getTime() -
              new Date(e.createdAt || 0).getTime(),
          )
          .slice(0, 200);
        replaceCachedDatabase(r);
        persistNotificationRecord(i);
        return p(i);
      }
      r[e].push(i);
      if (!n.silent) {
        let description = buildAuditDescription(r, e, `CREATED`, null, i, n);
        x(r, `CREATED`, n.module || e, description, i.id, {
          noteComment: description,
          assetId: i.assetId || ``,
          departmentId: i.departmentId || ``,
        });
      }
      y(r);
      return p(i);
    },
    update(e, t, n, r = {}) {
      let i = p(v()),
        a = i[e]?.findIndex((e) => e.id === t) ?? -1;
      if (a < 0) throw Error(`Record not found.`);
      e === `assets` && (n = { ...n, assetId: t });
      let before = p(i[e][a]);
      i[e][a] = { ...i[e][a], ...n, id: t, updatedAt: m() };
      if (!r.silent) {
        let description = buildAuditDescription(
          i,
          e,
          `UPDATED`,
          before,
          i[e][a],
          r,
        );
        x(i, `UPDATED`, r.module || e, description, t, {
          noteComment: description,
          assetId: i[e][a].assetId || ``,
          departmentId: i[e][a].departmentId || ``,
        });
      }
      y(i);
      return p(i[e][a]);
    },
    remove(e, t, n = {}) {
      let r = p(v());
      if (b[e]) {
        let n = b[e];
        if (
          [`assets`, `rental`, `tieups`, `ecri`].some((e) =>
            (r[e] || []).some((e) => n.some((n) => e[n] === t)),
          )
        )
          throw Error(
            `This value is used by existing records and cannot be deleted.`,
          );
      }
      let i = r[e]?.findIndex((e) => e.id === t) ?? -1;
      if (i < 0) throw Error(`Record not found.`);
      if ([`assets`, `rental`, `tieups`].includes(e)) {
        let a = p(r[e][i]);
        if (Number(a.isDeleted) === 1) return p(a);
        r[e][i] = { ...a, isDeleted: 1, updatedAt: m() };
        if (!n.silent) {
          let description = buildAuditDescription(r, e, `DELETED`, a, null, n);
          x(r, `DELETED`, n.module || e, description, t, {
            noteComment: description,
            assetId: a.assetId || ``,
            departmentId: a.departmentId || ``,
          });
        }
        y(r);
        return p(r[e][i]);
      }
      let [a] = r[e].splice(i, 1);
      if (!n.silent) {
        let description = buildAuditDescription(r, e, `DELETED`, a, null, n);
        x(r, `DELETED`, n.module || e, description, t, {
          noteComment: description,
          assetId: a.assetId || ``,
          departmentId: a.departmentId || ``,
        });
      }
      y(r);
      return p(a);
    },
    log(e, t, n, r = ``, a = {}) {
      let i = p(v());
      (x(i, e, t, n, r, a), y(i));
    },
    markNotificationsRead(e = null) {
      let t = p(v()),
        n = e ? new Set(Array.isArray(e) ? e : [e]) : null,
        r = 0;
      t.notifications = (t.notifications || []).map((e) => {
        if (e.read || (n && !n.has(e.id))) return e;
        r += 1;
        return { ...e, read: !0, updatedAt: m() };
      });
      if (r) {
        replaceCachedDatabase(t);
        persistNotificationRead(n ? [...n] : null);
      }
      return r;
    },
    async saveAsset(e, t = `create`) {
      let n = await persistAssetRecord(e, t),
        r = p(v()),
        i = n.asset,
        a = r.assets.findIndex((e) => e.id === i.id || e.assetId === i.assetId);
      a >= 0 ? (r.assets[a] = i) : r.assets.push(i);
      if (n.audit) {
        r.audits = [
          n.audit,
          ...(r.audits || []).filter((e) => e.id !== n.audit.id),
        ].slice(0, 500);
      }
      if (n.asset?.assetId) {
        r.assetIdSequences ||= { B: 0, E: 0, I: 0 };
        let e = String(n.asset.assetId).match(/^AMS-([BEI])-(\d+)$/i);
        e &&
          (r.assetIdSequences[e[1].toUpperCase()] = Math.max(
            Number(r.assetIdSequences[e[1].toUpperCase()]) || 0,
            Number(e[2]) || 0,
          ));
      }
      replaceCachedDatabase(r);
      queueMicrotask(() =>
        typeof refreshPmsNotifications === `function`
          ? refreshPmsNotifications()
          : null,
      );
      return p(i);
    },
    async saveHistoryEntry(source, recordId, entry) {
      let result = await persistHistoryEntry(source, recordId, entry),
        history = result.history,
        database = p(v());
      if (!history || !history.id)
        throw Error(`The server did not return the saved history entry.`);
      database.audits = [
        history,
        ...(database.audits || []).filter((item) => item.id !== history.id),
      ].slice(0, 500);
      replaceCachedDatabase(database);
      return p(history);
    },
    waitForSave() {
      return window.amsGetPendingSave();
    },
    replaceState(e, t = {}) {
      return p(replaceCachedDatabase(e, t.notify !== !1));
    },
    subscribe(e) {
      return (f.add(e), () => f.delete(e));
    },
    async restoreDatabaseBaseline() {
      let response = await fetch(
        `${window.__AMS_API_BASE__ || `api`}/state.php`,
        {
          method: `POST`,
          credentials: `same-origin`,
          headers: {
            "Content-Type": `application/json`,
            "X-CSRF-Token": window.__AMS_CSRF_TOKEN__ || ``,
          },
          body: JSON.stringify({ action: `reset` }),
        },
      );
      let result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok)
        throw Error(result.error || `The SQL baseline could not be restored.`);
      cachedDatabase = p(result.state);
      window.__AMS_BOOTSTRAP__ = cachedDatabase;
      f.forEach((subscriber) => subscriber());
      return p(cachedDatabase);
    },
    restoreBackup(e) {
      if (!e || typeof e !== `object` || e.version !== 1)
        throw Error(`This is not a supported AMS database backup.`);
      let t = [
        `assets`,
        `rental`,
        `tieups`,
        `statuses`,
        `categories`,
        `providers`,
        `riskCodes`,
        `manufacturers`,
        `suppliers`,
        `departments`,
        `ecri`,
        `documents`,
        `users`,
        `notifications`,
        `audits`,
      ];
      if (t.some((t) => !Array.isArray(e[t])))
        throw Error(`The AMS database backup is incomplete or damaged.`);
      let n = p(e);
      delete n.loginBootstrapOnly;
      x(n, `IMPORT`, `Database Backup`, `AMS database backup restored`, ``, {
        notes: `AMS database backup restored with ${n.assets.length} assets, ${n.rental.length} rental records, and ${n.tieups.length} tie-up records.`,
        eventType: `Import`,
        auditSource: `database-backup`,
      });
      window.amsDatabaseRestoreInProgress = !0;
      try {
        y(n);
      } finally {
        window.amsDatabaseRestoreInProgress = !1;
      }
      return p(v());
    },
  },
  C = `amsSession:v1`;
function T() {
  if (!window.__AMS_SESSION__?.id)
    throw Error(`Use the PHP sign-in page to authenticate.`);
  return {
    userId: window.__AMS_SESSION__.id,
    signedInAt: window.__AMS_SESSION__.signedInAt || new Date().toISOString(),
    server: !0,
  };
}
function E() {
  return window.__AMS_SESSION__?.id
    ? {
        userId: window.__AMS_SESSION__.id,
        signedInAt: window.__AMS_SESSION__.signedInAt || ``,
        server: !0,
      }
    : null;
}
async function D() {
  let session = E(),
    user = session ? S.get(`users`, session.userId) : null;
  if (session)
    S.log(
      `LOGOUT`,
      `Authentication`,
      `${user?.name || window.__AMS_SESSION__?.name || `User`} signed out`,
      session.userId,
    );
  try {
    await serverSaveChain.catch(() => null);
    await fetch(`${window.__AMS_API_BASE__ || `api`}/auth.php`, {
      method: `POST`,
      credentials: `same-origin`,
      headers: {
        "Content-Type": `application/json`,
        "X-CSRF-Token": window.__AMS_CSRF_TOKEN__ || ``,
      },
      body: JSON.stringify({ action: `logout` }),
    });
  } finally {
    window.__AMS_SESSION__ = null;
    localStorage.removeItem(`amsSidebarDropdownState`);
  }
}
var O = `ams-server-files`,
  k = `files`;
function A() {
  return Promise.resolve({ serverBacked: !0 });
}
async function j() {
  throw Error(`Direct browser file storage is disabled.`);
}
var M = {
    async put(id, file) {
      if (id === `__ams_workspace_directory_handle__`) return !0;
      let form = new FormData();
      form.append(`id`, id);
      form.append(`file`, file, file.name || `document`);
      let response = await fetch(
        `${window.__AMS_API_BASE__ || `api`}/files.php`,
        {
          method: `POST`,
          credentials: `same-origin`,
          headers: { "X-CSRF-Token": window.__AMS_CSRF_TOKEN__ || `` },
          body: form,
        },
      );
      let result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok)
        throw Error(result.error || `The document could not be uploaded.`);
      return result;
    },
    async get(id) {
      if (id === `__ams_workspace_directory_handle__`) return null;
      let response = await fetch(
        `${window.__AMS_API_BASE__ || `api`}/files.php?id=${encodeURIComponent(id)}`,
        { credentials: `same-origin` },
      );
      if (response.status === 404) return null;
      if (!response.ok) throw Error(`The document could not be loaded.`);
      return response.blob();
    },
    async remove(id) {
      if (id === `__ams_workspace_directory_handle__`) return;
      let response = await fetch(
        `${window.__AMS_API_BASE__ || `api`}/files.php?id=${encodeURIComponent(id)}`,
        {
          method: `DELETE`,
          credentials: `same-origin`,
          headers: { "X-CSRF-Token": window.__AMS_CSRF_TOKEN__ || `` },
        },
      );
      let result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok)
        throw Error(result.error || `The document could not be deleted.`);
    },
    async clear() {
      let response = await fetch(
        `${window.__AMS_API_BASE__ || `api`}/files.php?all=1`,
        {
          method: `DELETE`,
          credentials: `same-origin`,
          headers: { "X-CSRF-Token": window.__AMS_CSRF_TOKEN__ || `` },
        },
      );
      let result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok)
        throw Error(result.error || `Document storage could not be cleared.`);
    },
  },
  N = [`application/pdf`, `image/png`, `image/jpeg`, `text/plain`];
function P(e) {
  if (!e) throw Error(`Choose a file to upload.`);
  if (!N.includes(e.type)) throw Error(`Use a PDF, PNG, JPG, or text file.`);
  if (e.size > 5242880) throw Error(`Files must be 5 MB or smaller.`);
  return !0;
}
var F =
  `BaBbBb.BbBaBb.BbBbBa.AbAbBc.AbAcBb.AcAbBb.AbBbAc.AbBcAb.AcBbAb.BbAbAc.BbAcAb.BcAbAb.AaBbCb.AbBaCb.AbBbCa.AaCbBb.AbCaBb.AbCbBa.BbCbAa.BbAaCb.BbAbCa.BaCbAb.BbCaAb.CaBaCa.CaAbBb.CbAaBb.CbAbBa.CaBbAb.CbBaAb.CbBbAa.BaBaBc.BaBcBa.BcBaBa.AaAcBc.AcAaBc.AcAcBa.AaBcAc.AcBaAc.AcBcAa.BaAcAc.BcAaAc.BcAcAa.AaBaCc.AaBcCa.AcBaCa.AaCaBc.AaCcBa.AcCaBa.CaCaBa.BaAcCa.BcAaCa.BaCaAc.BaCcAa.BaCaCa.CaAaBc.CaAcBa.CcAaBa.CaBaAc.CaBcAa.CcBaAa.CaDaAa.BbAdAa.DcAaAa.AaAbBd.AaAdBb.AbAaBd.AbAdBa.AdAaBb.AdAbBa.AaBbAd.AaBdAb.AbBaAd.AbBdAa.AdBaAb.AdBbAa.BdAbAa.BbAaAd.DaCaAa.BdAaAb.AcDaAa.AaAbDb.AbAaDb.AbAbDa.AaDbAb.AbDaAb.AbDbAa.DaAbAb.DbAaAb.DbAbAa.BaBaDa.BaDaBa.DaBaBa.AaAaDc.AaAcDa.AcAaDa.AaDaAc.AaDcAa.DaAaAc.DaAcAa.AaCaDa.AaDaCa.CaAaDa.DaAaCa.BaAdAb.BaAbAd.BaAbCb.BcCaAaB`.split(
    `.`,
  );
