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
  serverRevisions = window.__AMS_REVISIONS__ || {};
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
function enqueueWorkspaceSave(save) {
  const result = serverSaveChain.catch(() => null).then(save);
  serverSaveChain = result;
  return result;
}
async function persistServerState(changes, revisions) {
  const response = await fetch(`${window.__AMS_API_BASE__ || `api`}/state.php`, {
    method: `PUT`,
    credentials: `same-origin`,
    headers: {
      "Content-Type": `application/json`,
      "X-CSRF-Token": window.__AMS_CSRF_TOKEN__ || ``,
    },
    body: JSON.stringify({ changes, revisions }),
  });
  const result = await response.json().catch(() => ({}));
  if (response.status === 401) location.replace(`index.php?reason=session`);
  if (!response.ok || !result.ok)
    throw Error(result.error || `The database could not save this change.`);
  serverRevisions = result.revisions;
  replaceCachedDatabase(result.state);
}
function replaceCachedDatabase(database, notify = !0) {
  cachedDatabase = p(database);
  window.__AMS_BOOTSTRAP__ = cachedDatabase;
  window.amsLastPreparedDatabase = null;
  notify && f.forEach((subscriber) => subscriber());
  return cachedDatabase;
}
function saveWorkspaceCollections(changes) {
  const revisions = Object.fromEntries(
    Object.keys(changes).map((collection) => [collection, serverRevisions[collection]]),
  );
  return enqueueWorkspaceSave(() => persistServerState(changes, revisions));
}
function isWorkspaceAdministrator() {
  return String(window.__AMS_SESSION__?.role || ``).trim().toLowerCase() === `system administrator`;
}
async function persistNotificationRecord(notification) {
  if (!isWorkspaceAdministrator()) return;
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
  if (!isWorkspaceAdministrator()) return;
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
  if (!isWorkspaceAdministrator()) return;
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
async function persistAssetRecord(asset, action, revision) {
  let response = await fetch(`${window.__AMS_API_BASE__ || `api`}/assets.php`, {
    method: `POST`,
    credentials: `same-origin`,
    headers: {
      "Content-Type": `application/json`,
      "X-CSRF-Token": window.__AMS_CSRF_TOKEN__ || ``,
    },
    body: JSON.stringify({ action, asset, revision }),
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
    async create(collection, values) {
      const records = p(v()[collection]);
      if (!Array.isArray(records)) throw Error(`Unknown collection: ${collection}`);
      const record = {
        ...values,
        id: collection === `assets` ? values.assetId : values.id || h(collection.slice(0, 4)),
        createdAt: values.createdAt || m(),
      };
      if (collection === `notifications`) {
        if (!String(record.id).startsWith(`pms-`))
          throw Error(`Only PMS warnings may be stored in the notification center.`);
        replaceCachedDatabase({ ...v(), notifications: [record, ...records].slice(0, 200) });
        await persistNotificationRecord(record);
        return p(record);
      }
      await saveWorkspaceCollections({ [collection]: [...records, record] });
      return this.get(collection, record.id, { includeDeleted: true }) || { id: record.id };
    },
    async update(collection, id, values) {
      const records = p(v()[collection]);
      const index = records?.findIndex((record) => record.id === id) ?? -1;
      if (index < 0) throw Error(`Record not found.`);
      records[index] = { ...records[index], ...values, id, updatedAt: m() };
      await saveWorkspaceCollections({ [collection]: records });
      return this.get(collection, id, { includeDeleted: true }) || { id };
    },
    async remove(collection, id) {
      const state = v();
      const referenceFields = b[collection];
      if (referenceFields && [`assets`, `rental`, `tieups`, `ecri`].some(
        (name) => (state[name] || []).some(
          (record) => referenceFields.some((field) => record[field] === id),
        ),
      )) throw Error(`This value is used by existing records and cannot be deleted.`);

      if ([`assets`, `rental`, `tieups`].includes(collection))
        return this.update(collection, id, { isDeleted: 1 });

      const records = state[collection] || [];
      if (!records.some((record) => record.id === id)) throw Error(`Record not found.`);
      await saveWorkspaceCollections({ [collection]: records.filter((record) => record.id !== id) });
    },
    async log(action, module, _description, recordId = null) {
      try {
        const response = await fetch(`${window.__AMS_API_BASE__ || `api`}/audit-log.php`, {
          method: `POST`,
          credentials: `same-origin`,
          headers: {
            "Content-Type": `application/json`,
            "X-CSRF-Token": window.__AMS_CSRF_TOKEN__ || ``,
          },
          body: JSON.stringify({ action, module, recordId }),
        });
        if (!response.ok) console.error(`AMS could not record the activity.`);
      } catch (error) {
        console.error(`AMS could not record the activity.`, error);
      }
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
      const revision = serverRevisions.assets;
      return enqueueWorkspaceSave(async () => {
        let n = await persistAssetRecord(e, t, revision),
          r = p(v()),
          i = n.asset;
        r.assets = n.assets;
        Object.assign(serverRevisions, n.revisions);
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
      });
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
    async restoreBackup(backup) {
      if (!backup || backup.version !== 1)
        throw Error(`This is not a supported AMS database backup.`);
      const collections = Object.keys(serverRevisions);
      if (collections.some((collection) => !Array.isArray(backup[collection])))
        throw Error(`The AMS database backup is incomplete or damaged.`);
      await saveWorkspaceCollections(Object.fromEntries(
        collections.map((collection) => [collection, backup[collection]]),
      ));
    },
    applyServerCollections(state, revisions) {
      Object.assign(serverRevisions, revisions);
      replaceCachedDatabase({ ...v(), ...state });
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
    async put(id, file, metadata) {
      if (id === `__ams_workspace_directory_handle__`) return !0;
      let form = new FormData();
      form.append(`id`, id);
      form.append(`file`, file, file.name || `document`);
      for (const [key, value] of Object.entries(metadata)) {
        if (value != null) form.append(key, value);
      }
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
    async get(id, download = false) {
      if (id === `__ams_workspace_directory_handle__`) return null;
      let response = await fetch(
        `${window.__AMS_API_BASE__ || `api`}/files.php?id=${encodeURIComponent(id)}${download ? `&download=1` : ``}`,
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
