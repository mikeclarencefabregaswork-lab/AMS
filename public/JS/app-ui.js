/**
 * Shared feedback, forms, navigation, permissions, and application shell.
 * Icon definitions live in app-icons.js.
 */
var savedRecordMotionId = ``,
  historyEntryMotionPending = !1;
function restartMotionClass(e, t, n = 700) {
  if (!e || matchMedia(`(prefers-reduced-motion: reduce)`).matches) return;
  (e.classList.remove(t),
    void e.offsetWidth,
    e.classList.add(t),
    setTimeout(() => e.classList.remove(t), n));
}
function markRecordSaved(e) {
  if (!e) return;
  let t = String(e);
  savedRecordMotionId = t;
  let n = () => {
    if (savedRecordMotionId !== t) return;
    let e = [...document.querySelectorAll(`#app-main [data-record-id]`)].find(
      (e) => e.dataset.recordId === savedRecordMotionId,
    );
    if (!e) return;
    ((savedRecordMotionId = ``), restartMotionClass(e, `record-saved`, 1100));
  };
  (requestAnimationFrame(n), setTimeout(n));
  setTimeout(() => {
    savedRecordMotionId === t && (savedRecordMotionId = ``);
  }, 1500);
}
function markHistoryEntrySaved() {
  historyEntryMotionPending = !0;
  let e = () => {
    if (!historyEntryMotionPending) return;
    let e = document.querySelector(
      `#app-main .timeline > li:first-child, #app-main .asset-history-table tbody tr:first-child, #app-main .agreement-history-table tbody tr:first-child`,
    );
    if (!e) return;
    ((historyEntryMotionPending = !1),
      restartMotionClass(
        e,
        e.matches(`tr`) ? `record-saved` : `history-entry-new`,
        900,
      ));
  };
  (requestAnimationFrame(e), setTimeout(e));
}
function playPageEntrance() {
  restartMotionClass(document.querySelector(`#app-main`), `page-entering`, 500);
}
function renderLoadingSkeleton(e = `Loading content`) {
  return `<div class="loading-skeleton" role="status" aria-live="polite" aria-label="${$(e)}"><b class="sr-only">${$(e)}</b><span aria-hidden="true"></span><span aria-hidden="true"></span><span aria-hidden="true"></span></div>`;
}
var resultModalQueue = [],
  resultModalOpen = !1;
function showNextResultModal() {
  if (resultModalOpen || !resultModalQueue.length) return;
  resultModalOpen = !0;
  let { message, type, resolve } = resultModalQueue.shift(),
    isError = type === `error`,
    previouslyFocused = document.activeElement,
    layer = document.createElement(`div`);
  layer.className = `modal-layer result-modal-layer open`;
  layer.innerHTML = `<div class="modal-backdrop" data-result-close></div>
    <section class="modal-card result-modal-card result-${isError ? `error` : `success`}" role="dialog" aria-modal="true" aria-labelledby="result-modal-title" aria-describedby="result-modal-message">
      <button class="icon-button result-modal-close" type="button" data-result-close aria-label="Close result">${Ob(`x`)}</button>
      <div class="result-modal-content">
        <span class="result-modal-icon">${Ob(isError ? `circle-x` : `circle-check`)}</span>
        <p class="eyebrow">${isError ? `ACTION UNSUCCESSFUL` : `ACTION SUCCESSFUL`}</p>
        <h2 id="result-modal-title">${isError ? `Something went wrong` : `Completed successfully`}</h2>
        <p id="result-modal-message">${$(message)}</p>
      </div>
      <footer class="modal-footer">
        <button class="button primary" type="button" data-result-close>OK</button>
      </footer>
    </section>`;
  document.body.append(layer);
  Db(layer);

  let closed = !1;
  function closeResultModal() {
    if (closed) return;
    closed = !0;
    document.removeEventListener(`keydown`, handleResultModalKeydown);
    layer.classList.add(`closing`);
    let finish = () => {
      layer.remove();
      resultModalOpen = !1;
      previouslyFocused?.focus?.();
      resolve();
      showNextResultModal();
    };
    matchMedia(`(prefers-reduced-motion: reduce)`).matches
      ? finish()
      : setTimeout(finish, 200);
  }
  function handleResultModalKeydown(event) {
    if (event.key === `Escape`) {
      closeResultModal();
      return;
    }
    if (event.key !== `Tab`) return;
    let focusable = [
      ...layer.querySelectorAll(
        `button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])`,
      ),
    ];
    if (!focusable.length) return;
    let first = focusable[0],
      last = focusable.at(-1);
    event.shiftKey && document.activeElement === first
      ? (event.preventDefault(), last.focus())
      : !event.shiftKey &&
        document.activeElement === last &&
        (event.preventDefault(), first.focus());
  }
  layer
    .querySelectorAll(`[data-result-close]`)
    .forEach((button) => button.addEventListener(`click`, closeResultModal));
  document.addEventListener(`keydown`, handleResultModalKeydown);
  requestAnimationFrame(() =>
    layer.querySelector(`.modal-footer button`)?.focus(),
  );
}
var toastSequence = 0,
  activeToasts = new Map(),
  knownNotificationIds = new Set(),
  notificationCenterReady = !1,
  suppressedNotificationToastIds = new Set(),
  lastFeedbackNotification = { key: ``, timestamp: 0 };
function toastType(e = `info`) {
  return [`success`, `error`, `warning`, `info`].includes(e) ? e : `info`;
}
function toastTitle(e) {
  return {
    success: `Action completed`,
    error: `Action unsuccessful`,
    warning: `Attention needed`,
    info: `Notification`,
  }[toastType(e)];
}
function toastIcon(e) {
  return {
    success: `circle-check`,
    error: `circle-alert`,
    warning: `triangle-alert`,
    info: `circle-dot`,
  }[toastType(e)];
}
function notificationTone(e = {}) {
  if ([`success`, `error`, `warning`, `info`].includes(e.type)) return e.type;
  let t = `${e.title || ``} ${e.message || ``}`.toLowerCase();
  if (/error|failed|failure|unsuccessful|could not|unable/.test(t))
    return `error`;
  if (/warning|attention|due|overdue|repair|inactive|disposal/.test(t))
    return `warning`;
  if (
    /created|saved|updated|completed|success|restored|matched|downloaded/.test(
      t,
    )
  )
    return `success`;
  return `info`;
}
const PMS_WARNING_WINDOW_DAYS = 30,
  PMS_NOTIFICATION_LIMIT = 200,
  PMS_EXCLUDED_STATUSES = new Set([
    `disposed`,
    `condemned`,
    `for disposal`,
    `trade in`,
    `pull out`,
    `inactive`,
    `deleted`,
  ]);
function pmsDateOnly(e) {
  let t = String(e || ``)
    .trim()
    .slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return ``;
  let n = new Date(`${t}T00:00:00`);
  return Number.isNaN(n.getTime()) ? `` : t;
}
function pmsTodayIso(e = new Date()) {
  return `${e.getFullYear()}-${String(e.getMonth() + 1).padStart(2, `0`)}-${String(e.getDate()).padStart(2, `0`)}`;
}
function pmsDayNumber(e) {
  let [t, n, r] = pmsDateOnly(e).split(`-`).map(Number);
  return t && n && r ? Math.floor(Date.UTC(t, n - 1, r) / 864e5) : NaN;
}
function pmsDaysBetween(e, t) {
  let n = pmsDayNumber(e),
    r = pmsDayNumber(t);
  return Number.isFinite(n) && Number.isFinite(r) ? r - n : NaN;
}
function pmsFormatDate(e) {
  let t = pmsDateOnly(e);
  if (!t) return `an unspecified date`;
  return new Intl.DateTimeFormat(undefined, {
    month: `short`,
    day: `numeric`,
    year: `numeric`,
  }).format(new Date(`${t}T00:00:00`));
}
function pmsFrequencyMonths(e = {}) {
  let t = String(e.pmsFrequency || e.pFrequency || ``)
    .trim()
    .toLowerCase();
  if (/month/.test(t) && !/semi/.test(t)) return 1;
  if (/quarter/.test(t)) return 3;
  if (/trice|three|3/.test(t)) return 4;
  return 6;
}
function pmsAddMonths(e, t) {
  let n = pmsDateOnly(e);
  if (!n) return ``;
  let [r, i, a] = n.split(`-`).map(Number),
    o = new Date(r, i - 1 + Number(t || 0), 1),
    s = new Date(o.getFullYear(), o.getMonth() + 1, 0).getDate();
  o.setDate(Math.min(a, s));
  return pmsTodayIso(o);
}
function pmsAuditMatchesAsset(e = {}, t = {}) {
  let n = new Set(
    [t.id, t.assetId, t.bizboxCode]
      .map((e) =>
        String(e || ``)
          .trim()
          .toLowerCase(),
      )
      .filter(Boolean),
  );
  return [e.entityId, e.assetId]
    .map((e) =>
      String(e || ``)
        .trim()
        .toLowerCase(),
    )
    .some((e) => e && n.has(e));
}
function isCompletedPmsAudit(e = {}) {
  let t =
    `${e.action || ``} ${e.serviceType || ``} ${e.eventType || ``} ${e.module || ``}`.toLowerCase();
  return /preventive maintenance/.test(t) || /(^|\s)pms($|\s)/.test(t);
}
function latestCompletedPmsDate(e, t) {
  return (
    t
      .filter((t) => pmsAuditMatchesAsset(t, e) && isCompletedPmsAudit(t))
      .map((e) => pmsDateOnly(e.serviceDate || e.timestamp))
      .filter(Boolean)
      .sort()
      .at(-1) || ``
  );
}
function pmsAssetStatusName(e = {}) {
  return String(e.status || S.resolve(`statuses`, e.statusId) || ``)
    .trim()
    .toLowerCase();
}
function pmsHash(e) {
  let t = 2166136261,
    n = 2246822519;
  for (let r of String(e)) {
    t ^= r.charCodeAt(0);
    t = Math.imul(t, 16777619);
    n ^= r.charCodeAt(0) + 31;
    n = Math.imul(n, 3266489917);
  }
  return `${(t >>> 0).toString(16).padStart(8, `0`)}${(n >>> 0).toString(16).padStart(8, `0`)}`;
}
function pmsNotificationId(e, t, n) {
  return `pms-${e}-${pmsHash(`${t}|${n}`)}`;
}
function buildPmsWarningNotifications(e = {}) {
  let today = pmsTodayIso(e.today instanceof Date ? e.today : new Date()),
    audits = S.list(`audits`),
    existing = new Map(
      S.list(`notifications`)
        .filter((item) => String(item.id || ``).startsWith(`pms-`))
        .map((item) => [item.id, item]),
    ),
    warnings = [];
  S.list(`assets`).forEach((asset) => {
    if (
      Number(asset.isDeleted) === 1 ||
      PMS_EXCLUDED_STATUSES.has(pmsAssetStatusName(asset))
    )
      return;
    let dueDate = pmsDateOnly(asset.nextPms),
      completedDate = latestCompletedPmsDate(asset, audits);
    if (!dueDate) return;
    if (completedDate && pmsDaysBetween(dueDate, completedDate) >= 0)
      dueDate = pmsAddMonths(completedDate, pmsFrequencyMonths(asset));
    let daysUntilDue = pmsDaysBetween(today, dueDate);
    if (
      !Number.isFinite(daysUntilDue) ||
      daysUntilDue > PMS_WARNING_WINDOW_DAYS
    )
      return;
    let kind =
        daysUntilDue < 0 ? `missing` : daysUntilDue === 0 ? `due` : `nearing`,
      id = pmsNotificationId(kind, asset.id || asset.assetId, dueDate),
      previous = existing.get(id),
      assetId = String(asset.assetId || asset.id || `Asset`),
      equipment = String(asset.equipment || `Equipment`),
      message =
        kind === `missing`
          ? `${assetId} · ${equipment} passed its PMS due date on ${pmsFormatDate(dueDate)}, and no completed PMS was recorded for this schedule.`
          : kind === `due`
            ? `${assetId} · ${equipment} has a PMS due today (${pmsFormatDate(dueDate)}).`
            : `${assetId} · ${equipment} has a PMS due on ${pmsFormatDate(dueDate)} (${daysUntilDue} day${daysUntilDue === 1 ? `` : `s`} remaining).`;
    warnings.push({
      id,
      title:
        kind === `missing`
          ? `PMS completion missing`
          : kind === `due`
            ? `PMS due today`
            : `PMS nearing due`,
      message,
      read: previous?.read === !0,
      createdAt: previous?.createdAt || m(),
      route: `asset-details?id=${encodeURIComponent(asset.id || asset.assetId)}`,
      type: `warning`,
      pmsKind: kind,
      dueDate,
      assetId,
      priority: kind === `missing` ? 0 : kind === `due` ? 1 : 2,
    });
  });
  warnings.sort(
    (left, right) =>
      left.priority - right.priority ||
      String(left.dueDate).localeCompare(String(right.dueDate)) ||
      String(left.assetId).localeCompare(String(right.assetId)),
  );
  if (warnings.length > PMS_NOTIFICATION_LIMIT) {
    let hiddenCount = warnings.length - (PMS_NOTIFICATION_LIMIT - 1),
      summaryId = `pms-summary-${today.replaceAll(`-`, ``)}`,
      previous = existing.get(summaryId);
    warnings = warnings.slice(0, PMS_NOTIFICATION_LIMIT - 1);
    warnings.push({
      id: summaryId,
      title: `Additional PMS warnings`,
      message: `${hiddenCount} additional PMS warning${hiddenCount === 1 ? `` : `s`} require review. Use the Asset List PMS filters to inspect the remaining schedules.`,
      read: previous?.read === !0,
      createdAt: previous?.createdAt || m(),
      route: `asset-list`,
      type: `warning`,
      pmsKind: `summary`,
      dueDate: today,
      priority: 3,
    });
  }
  return warnings.map(({ priority, ...warning }) => warning);
}
function announcePmsWarnings(e = []) {
  if (!e.length) return;
  animateNotificationBell();
  if (e.length > 3) {
    showToast(`${e.length} new PMS warnings require attention.`, `warning`, {
      title: `PMS warnings updated`,
      duration: 7000,
      actionLabel: `Review`,
      onAction: () => document.querySelector(`.notification-button`)?.click(),
    });
    return;
  }
  e.forEach((e) =>
    showToast(e.message || e.title, `warning`, {
      title: e.title || `PMS warning`,
      duration: 7000,
      actionLabel: e.route ? `View asset` : ``,
      onAction: e.route ? () => qb(e.route) : null,
    }),
  );
}
function refreshPmsNotifications(e = {}) {
  let t = S.list(`notifications`).filter((e) =>
      String(e.id || ``).startsWith(`pms-`),
    ),
    n = new Set(t.map((e) => e.id)),
    r = buildPmsWarningNotifications(),
    i = r.filter((e) => !n.has(e.id)),
    a = S.snapshot();
  a.notifications = r;
  S.replaceState(a, { notify: e.notify !== !1 });
  e.persist !== !1 && persistPmsNotificationSet(r);
  return i;
}
window.refreshPmsNotifications = refreshPmsNotifications;
function ensureToastRegion() {
  let e = document.querySelector(`#toast-region`);
  if (e) return e;
  e = document.createElement(`div`);
  e.id = `toast-region`;
  e.className = `toast-region`;
  e.setAttribute(`aria-label`, `Application notifications`);
  document.body.append(e);
  return e;
}
function dismissToast(e, t = `programmatic`) {
  let n = activeToasts.get(e);
  if (!n || n.closed) return;
  n.closed = !0;
  (clearTimeout(n.timer),
    n.element.classList.add(`toast-leaving`),
    n.element.setAttribute(`data-dismiss-reason`, t));
  let r = () => {
    (n.element.remove(), activeToasts.delete(e), n.resolve?.(t));
  };
  matchMedia(`(prefers-reduced-motion: reduce)`).matches
    ? r()
    : setTimeout(r, 220);
}
function showToast(e, t = `info`, n = {}) {
  let r = toastType(t),
    i = String(e || `Notification`),
    a = String(n.title || toastTitle(r)),
    o = Math.max(0, Number(n.duration ?? (r === `error` ? 8000 : 4600))),
    s = `toast-${++toastSequence}`,
    c = ensureToastRegion(),
    l = document.createElement(`article`),
    u = n.actionLabel && typeof n.onAction === `function`;
  l.className = `toast toast-${r}`;
  l.id = s;
  l.setAttribute(`role`, r === `error` || r === `warning` ? `alert` : `status`);
  l.setAttribute(
    `aria-live`,
    r === `error` || r === `warning` ? `assertive` : `polite`,
  );
  l.innerHTML = `<span class="toast-accent" aria-hidden="true"></span><span class="toast-icon" aria-hidden="true">${Ob(toastIcon(r))}</span><span class="toast-copy"><strong>${$(a)}</strong><span>${$(i)}</span></span>${u ? `<button class="toast-action" type="button" data-toast-action>${$(n.actionLabel)}</button>` : ``}<button class="icon-button toast-close" type="button" data-toast-close aria-label="Dismiss notification">${Ob(`x`)}</button>${o ? `<span class="toast-progress" aria-hidden="true" style="--toast-duration:${o}ms"></span>` : ``}`;
  c.prepend(l);
  Db(l);
  while (c.children.length > 4) {
    let e = c.lastElementChild;
    if (!e) break;
    let t = activeToasts.get(e.id);
    (t &&
      (clearTimeout(t.timer),
      (t.closed = !0),
      activeToasts.delete(e.id),
      t.resolve?.(`overflow`)),
      e.remove());
  }
  let d = 0,
    f = o,
    g = !0,
    p = () => {
      let e = activeToasts.get(s);
      if (!o || !e || e.closed || !g) return;
      g = !1;
      d = performance.now();
      clearTimeout(e.timer);
      e.timer = setTimeout(() => dismissToast(s, `timeout`), f);
      l.classList.remove(`toast-paused`);
    },
    m = () => {
      let e = activeToasts.get(s);
      if (!o || !e || e.closed || g) return;
      g = !0;
      clearTimeout(e.timer);
      e.timer = null;
      f = Math.max(0, f - (performance.now() - d));
      l.classList.add(`toast-paused`);
    };
  let h = new Promise((e) =>
    activeToasts.set(s, {
      element: l,
      timer: null,
      resolve: e,
      closed: !1,
    }),
  );
  (l
    .querySelector(`[data-toast-close]`)
    ?.addEventListener(`click`, () => dismissToast(s, `close`)),
    l.querySelector(`[data-toast-action]`)?.addEventListener(`click`, () => {
      try {
        n.onAction();
      } finally {
        dismissToast(s, `action`);
      }
    }),
    l.addEventListener(`pointerenter`, m),
    l.addEventListener(`pointerleave`, p),
    l.addEventListener(`focusin`, m),
    l.addEventListener(`focusout`, (e) => {
      l.contains(e.relatedTarget) || p();
    }),
    requestAnimationFrame(() => l.classList.add(`toast-visible`)),
    p());
  return h;
}
window.showToast = showToast;
function createFeedbackNotification() {
  // Action feedback remains a transient toast. The notification center is
  // reserved exclusively for automatically generated PMS warnings.
  return null;
}
function animateNotificationBell() {
  let e = document.querySelector(`.notification-button`);
  if (!e) return;
  restartMotionClass(e, `notification-arrived`, 850);
}
function initializeNotificationCenter() {
  knownNotificationIds = new Set(S.list(`notifications`).map((e) => e.id));
  notificationCenterReady = !0;
  (ensureToastRegion(), ix());
}
function handleNotificationStateChange() {
  let e = S.list(`notifications`).filter((e) =>
      String(e.id || ``).startsWith(`pms-`),
    ),
    t = notificationCenterReady
      ? e.filter((e) => !knownNotificationIds.has(e.id))
      : [];
  (ix(),
    t.length && announcePmsWarnings(t),
    (knownNotificationIds = new Set(e.map((e) => e.id))),
    (notificationCenterReady = !0));
}
function kb(e, t = `success`) {
  let n = String(
      e ||
        (t === `error`
          ? `The action could not be completed.`
          : `The action was completed.`),
    ),
    r = t === `error` ? `error` : toastType(t);
  return showToast(n, r);
}
var Ab = null;
function jb() {
  Ab?.();
}

function trackEditForm(form, saveButton) {
  const readOnlyNames = new Set(
    [...form.elements].filter((field) => field.readOnly).map((field) => field.name),
  );
  const snapshot = () =>
    JSON.stringify(
      [...new FormData(form)]
        .filter(([name]) => !readOnlyNames.has(name))
        .map(([name, value]) => {
          const type = form.elements.namedItem(name)?.type;
          if (type === `number` && value !== ``) return [name, Number(value)];
          return [name, typeof value === `string` && type !== `password` ? value.trim() : value];
        }),
    );
  const initialValues = snapshot();
  let saving = false;
  const refresh = () => {
    saveButton.disabled = saving || snapshot() === initialValues;
  };

  form.addEventListener(`input`, refresh);
  form.addEventListener(`change`, refresh);
  refresh();

  return (isSaving) => {
    saving = isSaving;
    refresh();
  };
}

function Mb({
  title: e,
  description: t = ``,
  content: n,
  confirmText: r = `Save changes`,
  cancelText: i = `Cancel`,
  danger: a = !1,
  onConfirm: o,
  size: s = `medium`,
  onClose: c = null,
  editForm = null,
}) {
  jb();
  let m = document.activeElement,
    l = document.createElement(`div`);
  ((l.className = `modal-layer open`),
    (l.innerHTML = `<div class="modal-backdrop" data-modal-close></div>
    <section class="modal-card modal-${s}" role="dialog" aria-modal="true" aria-labelledby="modal-title" aria-describedby="modal-description">
      <header class="modal-header"><div><p class="eyebrow">AMS WORKSPACE</p><h2 id="modal-title">${$(e)}</h2>${t ? `<p id="modal-description">${$(t)}</p>` : `<span id="modal-description" class="sr-only">${$(e)}</span>`}</div><button class="icon-button" type="button" data-modal-close aria-label="Close dialog">${Ob(`x`)}</button></header>
      <div class="modal-body">${n}</div>
      <footer class="modal-footer"><button class="button secondary" type="button" data-modal-close>${$(i)}</button>${o ? `<button class="button ${a ? `danger` : `primary`}" type="button" data-modal-confirm>${$(r)}</button>` : ``}</footer>
    </section>`),
    document.body.appendChild(l),
    document.body.classList.add(`modal-open`));
  let u = l.querySelector(`.modal-card`),
    g = !1,
    d = () => [
      ...u.querySelectorAll(
        `button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])`,
      ),
    ],
    f = () => {
      if (!l.isConnected || g) return;
      ((g = !0), document.removeEventListener(`keydown`, p), (Ab = null));
      let e = () => {
          (l.remove(),
            document.querySelector(`.modal-layer`) ||
              document.body.classList.remove(`modal-open`),
            c?.(),
            m?.focus?.());
        },
        t = matchMedia(`(prefers-reduced-motion: reduce)`).matches;
      (l.classList.remove(`open`),
        l.classList.add(`closing`),
        t ? e() : setTimeout(e, 180));
    },
    p = (e) => {
      if ((e.key === `Escape` && f(), e.key === `Tab`)) {
        let t = d();
        if (!t.length) return;
        let n = t[0],
          r = t.at(-1);
        e.shiftKey && document.activeElement === n
          ? (e.preventDefault(), r.focus())
          : !e.shiftKey &&
            document.activeElement === r &&
            (e.preventDefault(), n.focus());
      }
    };
  const confirm = l.querySelector(`[data-modal-confirm]`);
  const form = editForm ? l.querySelector(editForm) : null;
  const setSaving = form && confirm
    ? trackEditForm(form, confirm)
    : (saving) => { confirm.disabled = saving; };
  form?.addEventListener(`submit`, (event) => {
    event.preventDefault();
    confirm?.click();
  });
  return (
    l
      .querySelectorAll(`[data-modal-close]`)
      .forEach((e) => e.addEventListener(`click`, f)),
    confirm?.addEventListener(`click`, async () => {
      if (g || confirm.disabled) return;
      try {
        setSaving(true);
        if ((await o(l)) !== false) f();
      } catch (e) {
        e?.amsSaveReported ||
          kb(e.message || `Something went wrong.`, `error`);
      } finally {
        if (!g) setSaving(false);
      }
    }),
    document.addEventListener(`keydown`, p),
    (Ab = f),
    Db(l),
    requestAnimationFrame(() => (d()[0] || u).focus()),
    l
  );
}
function Nb({ title: e, message: t, confirmText: n = `Delete`, onConfirm: r }) {
  return Mb({
    title: e,
    description: t,
    content: `<div class="confirm-message">${Ob(`triangle-alert`)}<p>${$(t)}</p></div>`,
    confirmText: n,
    danger: !0,
    onConfirm: r,
  });
}
function Pb({
  label: e,
  name: t,
  value: n = ``,
  type: r = `text`,
  required: i = !1,
  options: a = null,
  min: o = ``,
  max: s = ``,
  placeholder: c = ``,
  readonly: u = !1,
  help: d = ``,
  full: h = !1,
  error: v = ``,
}) {
  let l = i ? `required` : ``,
    f = u ? `readonly aria-readonly="true"` : ``,
    p = `${u ? ` system-generated-field` : ``}${h ? ` full` : ``}`,
    g = `field-${String(t).replace(/[^a-z0-9_-]/gi, `-`)}`,
    y = d ? `${g}-help` : ``,
    b = v ? `${g}-error` : ``,
    x = [y, b].filter(Boolean).join(` `),
    q = i
      ? `<span class="required-marker" aria-hidden="true">*</span><span class="sr-only"> required</span>`
      : ``,
    m = `${d ? `<small class="field-help${u ? ` system-generated-help` : ``}" id="${$(y)}">${$(d)}</small>` : ``}${v ? `<small class="field-error" id="${$(b)}">${$(v)}</small>` : ``}`,
    w = `${x ? `aria-describedby="${$(x)}"` : ``} ${v ? `aria-invalid="true" aria-errormessage="${$(b)}"` : ``}`;
  return a
    ? `<label class="field${p}" for="${$(g)}"><span>${$(e)}${q}</span><select id="${$(g)}" name="${$(t)}" ${l} ${w}><option value="">Select ${$(e.toLowerCase())}</option>${a.map((e) => `<option value="${$(e.value)}" ${String(e.value) === String(n) ? `selected` : ``}>${$(e.label)}</option>`).join(``)}</select>${m}</label>`
    : `<label class="field${p}" for="${$(g)}"><span>${$(e)}${q}${u ? `<em>Automatic & unique</em>` : ``}</span><input id="${$(g)}" name="${$(t)}" type="${$(r)}" value="${$(n)}" ${o === `` ? `` : `min="${$(o)}"`} ${s === `` ? `` : `max="${$(s)}"`} placeholder="${$(c)}" ${l} ${f} ${w}>${m}</label>`;
}
function Fb(e) {
  return Object.fromEntries(new FormData(e).entries());
}
function Qx(e, t) {
  if (!e) return ``;
  let [n, r, i] = String(e).split(`-`).map(Number),
    a =
      t === `monthly`
        ? 1
        : t === `quarterly`
          ? 3
          : t === `trice-yearly`
            ? 4
            : 6,
    o = r - 1 + a,
    s = n + Math.floor(o / 12),
    c = ((o % 12) + 12) % 12,
    l = Math.min(i, new Date(Date.UTC(s, c + 1, 0)).getUTCDate());
  return `${s}-${String(c + 1).padStart(2, `0`)}-${String(l).padStart(2, `0`)}`;
}
function statusPresentation(e) {
  let t = String(e || ``).trim(),
    n = t.toLowerCase().replace(/[_-]+/g, ` `).replace(/\s+/g, ` `),
    r = {
      condemned: `condemned`,
      disposed: `disposed`,
      "for disposal": `for-disposal`,
      "in service": `in-service`,
      inactive: `inactive`,
      "need attention": `need-attention`,
      "not in service": `not-in-service`,
      "pull out": `pull-out`,
      "trade in": `trade-in`,
      "under repair": `under-repair`,
      active: `active`,
      available: `available`,
      "out of service": `out-of-service`,
      "click and select one": `unselected`,
    }[n];
  if (!r && n.includes(`maintenance`)) r = `maintenance`;
  if (!r && n.includes(`due`)) r = `due-soon`;
  if (r) return { key: r, style: `` };
  let i = [...n].reduce((e, t) => ((e << 5) - e + t.charCodeAt(0)) | 0, 0),
    a = Math.abs(i) % 360;
  return {
    key: `custom`,
    style: ` style="--status-custom-light:hsl(${a} 67% 31%);--status-custom-dark:hsl(${a} 82% 73%)"`,
  };
}
function Ib(e) {
  let { key: t, style: n } = statusPresentation(e);
  return `<span class="badge status-badge status-${t}"${n}><span></span>${$(e || `—`)}</span>`;
}
function renderRiskBadge(e) {
  let t = String(e || ``).toLowerCase(),
    n = t.includes(`high`)
      ? `high`
      : t.includes(`medium`)
        ? `medium`
        : t.includes(`low`)
          ? `low`
          : `non-clinical`;
  return `<span class="badge risk-badge risk-${n}"><span></span>${$(e || `—`)}</span>`;
}
function Lb(e, t, n = `inbox`) {
  return `<div class="empty-state" role="status">${Ob(n)}<h3>${$(e)}</h3><p>${$(t)}</p></div>`;
}
var Rb = `amsColorTheme`,
  zb = `amsSidebarDropdownState`,
  Bb = () => {},
  Vb = null,
  sidebarController = {
    open: () => {},
    close: () => {},
    sync: () => {},
    trapFocus: () => {},
  },
  openPopoverTrigger = null,
  navigationSections = [
    {
      label: `Workspace`,
      items: [
        { route: `dashboard`, label: `Dashboard`, icon: `layout-dashboard` },
        { route: `asset-list`, label: `Asset List`, icon: `folder-kanban`, keywords: `inventory master file registry` },
        { route: `asset-lookup`, label: `Asset Lookup`, icon: `scan-barcode`, keywords: `barcode scanner find equipment` },
        {
          key: `agreements`,
          label: `Agreements`,
          icon: `file-text`,
          keywords: `master file contracts`,
          children: [
            [`rental-list`, `Rental List`],
            [`tie-up-list`, `Tie-up List`],
          ],
        },
      ],
    },
    {
      label: `Oversight`,
      items: [
        {
          key: `reports`,
          label: `Reports`,
          icon: `chart-no-axes-combined`,
          children: [
            [`information`, `Asset Information`],
            [`other-reports`, `Other Reports`],
          ],
        },
        {
          key: `audit`,
          label: `Audit History`,
          icon: `history`,
          keywords: `audit log`,
          children: [
            [`general-history`, `General History`],
            [`audit-asset-history`, `Asset History`],
            [`rental-history`, `Rental History`],
            [`tie-up-history`, `Tie-up History`],
          ],
        },
      ],
    },
    {
      label: `Administration`,
      items: [
        {
          key: `database`,
          label: `Reference Data`,
          icon: `database`,
          keywords: `database setup settings`,
          children: [
            [`asset-status`, `Asset Status`],
            [`category`, `Category`],
            [`department`, `Department`],
            [`pms-provider`, `PMS Provider`],
            [`risk-code`, `Risk Code`],
            [`manufacturer`, `Manufacturer`],
            [`supplier`, `Supplier`],
            [`ecri`, `ECRI`],
          ],
        },
        { route: `user-rights`, label: `User and Rights`, icon: `shield-check`, keywords: `permissions users access database setup` },
      ],
    },
  ],
  Ub = Object.fromEntries(
    navigationSections.flatMap(({ items }) =>
      items.flatMap(({ children, route, label }) => children ?? [[route, label]]),
    ),
  );
Object.assign(Ub, {
  information: `Information`,
  "asset-details": `Asset Details`,
  "asset-history": `Asset History`,
  barcode: `Asset Barcode`,
  "equipment-details": `Equipment Details`,
  "equipment-history": `Equipment History`,
  profile: `My Profile`,
});
function Wb(
  e = localStorage.getItem(Rb) ||
    (matchMedia(`(prefers-color-scheme: dark)`).matches ? `dark` : `light`),
) {
  ((document.documentElement.dataset.theme = e),
    (document.documentElement.style.colorScheme = e),
    document.querySelectorAll(`[data-theme-toggle]`).forEach((t) => {
      (t.setAttribute(`aria-pressed`, String(e === `dark`)),
        t.setAttribute(
          `aria-label`,
          e === `dark` ? `Switch to light mode` : `Switch to night mode`,
        ));
    }));
}
function Gb() {
  let e = document.documentElement.dataset.theme === `dark` ? `light` : `dark`;
  (localStorage.setItem(Rb, e), Wb(e));
}
function Kb() {
  let [e, t = ``] = (location.hash.replace(/^#\/?/, ``) || `dashboard`).split(
    `?`,
  );
  return { name: e, params: new URLSearchParams(t) };
}
function qb(e, t = !1) {
  (t ? history.replaceState(null, ``, `#${e}`) : (location.hash = e),
    t && ox());
}
function sidebarDestination({ name, params }) {
  if ([`asset-details`, `asset-history`, `barcode`, `master-file`].includes(name)) {
    return `asset-list`;
  }
  if (name === `equipment-details` || name === `equipment-history`) {
    return [`tieup`, `tie-up`, `tieups`].includes(params.get(`type`))
      ? `tie-up-list`
      : `rental-list`;
  }
  return {
    "database-setup": `asset-status`,
    "asset-reports": `information`,
    "audit-log": `general-history`,
  }[name] ?? name;
}

function sidebarDisclosureState() {
  try {
    return JSON.parse(localStorage.getItem(zb)) || {};
  } catch {
    return {};
  }
}

function sidebarLink(route, label, icon, current, context = ``) {
  const attributes = current ? ` aria-current="${current}"` : ``;
  const title = context
    ? `<span>${$(label)}<small>${$(context)}</small></span>`
    : `<span>${$(label)}</span>`;
  return `<a href="#${route}" class="nav-item"${attributes}>${icon ? Ob(icon) : ``}${title}${current ? Ob(`circle-check`, `nav-current-marker`) : ``}</a>`;
}

function renderSidebarNavigation(route = Kb()) {
  const nav = document.querySelector(`#main-nav`);
  const query = document.querySelector(`#sidebar-page-search`).value.trim().toLowerCase();
  const status = document.querySelector(`#sidebar-search-status`);
  const destination = sidebarDestination(route);
  const current = (page) => route.name === page ? `page` : destination === page ? `location` : ``;
  const profile = document.querySelector(`[data-sidebar-profile]`);
  if (route.name === `profile`) profile.setAttribute(`aria-current`, `page`);
  else profile.removeAttribute(`aria-current`);

  if (query) {
    const terms = query.split(/\s+/);
    const results = navigationSections.flatMap(({ label, items }) =>
      items.flatMap((item) => {
        const pages = item.children ?? [[item.route, item.label]];
        const context = item.children ? item.label : label;
        return pages
          .filter(([page, title]) =>
            canAccessRoute(page) &&
            terms.every((term) => `${title} ${context} ${label} ${item.keywords ?? ``}`.toLowerCase().includes(term)),
          )
          .map(([page, title]) => `<li>${sidebarLink(page, title, `file`, current(page), context)}</li>`);
      }),
    );
    nav.innerHTML = results.length
      ? `<ul class="nav-list nav-search-results">${results.join(``)}</ul>`
      : `<p class="nav-empty">No matching pages.</p>`;
    status.textContent = results.length
      ? `${results.length} matching ${results.length === 1 ? `page` : `pages`}`
      : `No matching pages.`;
    nav.scrollTop = 0;
  } else {
    const expanded = sidebarDisclosureState();
    nav.innerHTML = navigationSections.map(({ label, items }) => {
      const links = items.map((item) => {
        if (!item.children) {
          return canAccessRoute(item.route)
            ? `<li>${sidebarLink(item.route, item.label, item.icon, current(item.route))}</li>`
            : ``;
        }
        const children = item.children.filter(([page]) => canAccessRoute(page));
        if (!children.length) return ``;
        const active = children.some(([page]) => page === destination);
        const open = active || expanded[item.key] === true;
        const id = `nav-group-${item.key}`;
        return `<li class="nav-group${active ? ` current` : ``}">
          <button type="button" class="nav-item nav-toggle" data-nav-group="${item.key}" aria-controls="${id}" aria-expanded="${open}">
            ${Ob(item.icon)}<span>${$(item.label)}</span>${Ob(`chevron-down`, `chevron`)}
          </button>
          <div id="${id}" class="nav-children"${open ? `` : ` inert`}>
            <ul class="nav-list nav-child-list">
              ${children.map(([page, title]) => `<li>${sidebarLink(page, title, null, current(page))}</li>`).join(``)}
            </ul>
          </div>
        </li>`;
      }).join(``);
      return links
        ? `<div class="nav-section"><p class="nav-section-label">${$(label)}</p><ul class="nav-list">${links}</ul></div>`
        : ``;
    }).join(``);
    status.textContent = ``;
  }
  Db(nav);
}
function currentSignedInUser() {
  let session = E(),
    storedUser = session?.userId ? S.get(`users`, session.userId) : null,
    serverUser = window.__AMS_SESSION__ || null,
    fallbackUser = serverUser
      ? {
          id: serverUser.id || session?.userId || `session-user`,
          name: serverUser.name || serverUser.username || `Signed-in User`,
          username: serverUser.username || `user`,
          email: serverUser.email || ``,
          role: serverUser.role || `User`,
          departmentId: serverUser.departmentId || ``,
          active: serverUser.active !== !1,
          permissions: Array.isArray(serverUser.permissions)
            ? serverUser.permissions
            : [],
          initials:
            serverUser.initials ||
            (serverUser.name || serverUser.username || `User`)
              .split(/\s+/)
              .filter(Boolean)
              .slice(0, 2)
              .map((part) => part[0]?.toUpperCase() || ``)
              .join(``) ||
            `U`,
        }
      : null;
  return storedUser || fallbackUser || S.list(`users`)[0];
}
var routePermissions = {
  dashboard: [`dashboard`],
  "asset-status": [`database.manage`],
  category: [`database.manage`],
  "pms-provider": [`pms.manage`, `database.manage`],
  "risk-code": [`database.manage`],
  manufacturer: [`database.manage`],
  supplier: [`database.manage`],
  department: [`database.manage`],
  "user-rights": [`database.manage`],
  ecri: [`database.manage`],
  "asset-list": [`assets.view`],
  "asset-lookup": [`assets.view`],
  "asset-details": [`assets.view`],
  "asset-history": [`assets.view`],
  barcode: [`assets.view`],
  "rental-list": [`agreements.manage`],
  "tie-up-list": [`agreements.manage`],
  "equipment-details": [`agreements.manage`],
  "equipment-history": [`agreements.manage`],
  "audit-log": [`audit.view`],
  "general-history": [`audit.view`],
  "audit-asset-history": [`audit.view`],
  "rental-history": [`audit.view`],
  "tie-up-history": [`audit.view`],
  information: [`reports.view`],
  "other-reports": [`reports.view`],
  profile: [],
};
function hasPermission(e) {
  let t = currentSignedInUser(),
    normalizedRole = String(t?.role || ``)
      .trim()
      .toLowerCase();
  return (
    t?.active !== !1 &&
    (normalizedRole === `system administrator` ||
      (Array.isArray(t?.permissions) && t.permissions.includes(e)))
  );
}
const administratorRoutes = new Set([
  `asset-status`, `category`, `pms-provider`, `risk-code`, `manufacturer`,
  `supplier`, `department`, `user-rights`, `ecri`,
]);
function canAccessRoute(e) {
  if (e === `database-setup`) e = `asset-status`;
  if (e === `master-file`) e = `asset-list`;
  if (e === `asset-reports`) e = `information`;
  if (administratorRoutes.has(e)) return isWorkspaceAdministrator();
  let t = routePermissions[e];
  return Array.isArray(t) && (!t.length || t.some(hasPermission));
}
function firstAuthorizedRoute() {
  return [
    `dashboard`,
    `asset-list`,
    `rental-list`,
    `asset-status`,
    `pms-provider`,
    `general-history`,
    `information`,
    `profile`,
  ].find(canAccessRoute);
}
function amsCompanyName() {
  const company = window.__AMS_COMPANY__;
  return typeof company === "string" && company.trim() ? company.trim() : "Demo Company";
}

function Xb() {
  let e = currentSignedInUser() || {
      id: `session-user`,
      name: `Signed-in User`,
      username: `user`,
      role: `User`,
      email: ``,
      initials: `U`,
      active: !0,
      permissions: [],
    },
    t = S.list(`notifications`).filter((e) => !e.read).length;
  ((document.body.innerHTML = `<div class="app-shell">
    <aside class="sidebar" id="sidebar" aria-label="Primary navigation">
      <div class="brand"><img class="brand-logo" src="images/demo-company-logo.png" width="42" height="42" alt="" /><div><strong>${$(amsCompanyName())}</strong><span>Asset Management System</span></div><button type="button" class="icon-button sidebar-close" data-sidebar-close aria-controls="sidebar" aria-label="Close navigation">${Ob(`x`)}</button></div>
      <search class="sidebar-search" aria-label="Find a workspace page">
        <label class="sidebar-search-field" for="sidebar-page-search">
          ${Ob(`search`)}<span class="sr-only">Search pages</span>
          <input type="search" id="sidebar-page-search" placeholder="Search pages…" aria-controls="main-nav" autocomplete="off" />
        </label>
        <p id="sidebar-search-status" class="sr-only" role="status"></p>
      </search>
      <nav id="main-nav" aria-label="Workspace pages"></nav>
      <footer class="sidebar-footer">
        <a class="nav-item" href="#profile" data-sidebar-profile>${Ob(`user-round`)}<span>My Profile</span>${Ob(`chevron-right`, `nav-current-marker`)}</a>
      </footer>
    </aside>
    <button class="sidebar-backdrop" type="button" tabindex="-1" data-sidebar-close aria-hidden="true" aria-label="Close navigation"></button>
    <div class="workspace">
      <header class="topbar">
        <button type="button" class="icon-button menu-button" data-sidebar-open aria-controls="sidebar" aria-expanded="false" aria-label="Open navigation">${Ob(`menu`)}</button>
        <div class="topbar-context"><span data-section-context>Operations</span><strong data-page-context>Dashboard</strong></div>
        <div class="topbar-actions">
          <div class="live-time" data-live-time></div>
          <button type="button" class="icon-button" data-theme-toggle title="Change color theme">${Ob(`moon`)}<span class="sr-only">Toggle color theme</span></button>
          <div class="popover-wrap"><button type="button" class="icon-button notification-button" data-popover-trigger="notifications" aria-controls="notification-popover" aria-haspopup="true" aria-expanded="false" aria-label="PMS warnings">${Ob(`bell`)}${t ? `<span class="notification-count">${t}</span>` : ``}</button><div class="popover notification-popover" id="notification-popover" role="region" aria-label="PMS warnings" aria-hidden="true" data-popover="notifications"></div></div>
          <div class="popover-wrap"><button type="button" class="profile-trigger" data-popover-trigger="profile" aria-controls="profile-popover" aria-haspopup="true" aria-expanded="false"><span class="avatar">${$(e.initials)}</span><span><strong>${$(e.name)}</strong><small>${$(e.role)}</small></span>${Ob(`chevron-down`)}</button><div class="popover profile-popover" id="profile-popover" role="region" aria-label="Account menu" aria-hidden="true" data-popover="profile"></div></div>
        </div>
      </header>
      <main id="app-main" tabindex="-1"></main>
      <footer class="workspace-footer">
        <div class="workspace-footer-inner">
          <div class="workspace-footer-brand">
            <strong>${$(amsCompanyName())}</strong>
            <span>Asset Management System</span>
          </div>
          <span>AMS</span>
        </div>
      </footer>
    </div>
  </div>
  <div id="toast-region" class="toast-region" aria-label="Application notifications"></div>`),
    Zb(),
    Wb(),
    Db());
}
function Zb() {
  let e = document.querySelector(`#sidebar`),
    t = document.querySelector(`[data-sidebar-open]`),
    n = document.querySelector(`.sidebar-close`),
    workspace = document.querySelector(`.workspace`),
    r = matchMedia(`(max-width: 900px)`),
    i = (e) =>
      e.querySelectorAll(
        `a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])`,
      ),
    a = (a = !0) => {
      let i = document.body.classList.contains(`sidebar-open`);
      (document.body.classList.remove(`sidebar-open`),
        workspace.removeAttribute(`inert`),
        e.removeAttribute(`role`),
        e.removeAttribute(`aria-modal`),
        t?.setAttribute(`aria-expanded`, `false`));
      if (r.matches) {
        if (i && a && e.contains(document.activeElement)) t?.focus();
        e.setAttribute(`inert`, ``);
        e.setAttribute(`aria-hidden`, `true`);
      } else {
        (e.setAttribute(`aria-hidden`, `false`), e.removeAttribute(`inert`));
      }
    },
    o = () => {
      if (!r.matches) return;
      (document.body.classList.add(`sidebar-open`),
        e.removeAttribute(`inert`),
        e.setAttribute(`aria-hidden`, `false`),
        e.setAttribute(`role`, `dialog`),
        e.setAttribute(`aria-modal`, `true`),
        t?.setAttribute(`aria-expanded`, `true`),
        n?.focus(),
        workspace.setAttribute(`inert`, ``));
    },
    s = () => {
      if (r.matches && document.body.classList.contains(`sidebar-open`)) return;
      const previousFocus = document.activeElement;
      a(false);
      if (r.matches && e.contains(previousFocus)) t?.focus();
      else if (!r.matches && previousFocus === n) {
        document.querySelector(`#sidebar-page-search`)?.focus();
      }
    },
    c = (t) => {
      if (
        !r.matches ||
        !document.body.classList.contains(`sidebar-open`) ||
        t.key !== `Tab`
      )
        return;
      let a = [...i(e)].filter(
        (e) =>
          e.getClientRects().length &&
          !e.closest(`[hidden], [inert]`),
      );
      if (!a.length) return;
      let o = a[0],
        s = a[a.length - 1];
      if (t.shiftKey && document.activeElement === o) {
        (t.preventDefault(), s.focus());
      } else if (!t.shiftKey && document.activeElement === s) {
        (t.preventDefault(), o.focus());
      }
    };
  ((sidebarController = {
    open: o,
    close: a,
    sync: s,
    trapFocus: c,
  }),
    t?.addEventListener(`click`, o),
    document
      .querySelectorAll(`[data-sidebar-close]`)
      .forEach((e) => e.addEventListener(`click`, () => a(!0))),
    typeof r.addEventListener === `function`
      ? r.addEventListener(`change`, s)
      : r.addListener(s),
    s(),
    document
      .querySelector(`[data-theme-toggle]`)
      ?.addEventListener(`click`, Gb));
  let l = () => {
    let e = document.querySelector(`[data-live-time]`);
    (e &&
      (e.innerHTML = `${Ob(`calendar-days`)}<span>${new Intl.DateTimeFormat(`en-PH`, { month: `short`, day: `numeric`, year: `numeric` }).format(new Date())}<small>${new Intl.DateTimeFormat(`en-PH`, { hour: `2-digit`, minute: `2-digit` }).format(new Date())}</small></span>`),
      Db(e));
  };
  (l(),
    setInterval(l, 6e4),
    document.addEventListener(`click`, Qb),
    document.addEventListener(`keydown`, $b),
    window.addEventListener(`hashchange`, () => {
      document.querySelector(`#sidebar-page-search`).value = ``;
      ox();
    }));
  const search = document.querySelector(`#sidebar-page-search`);
  search.addEventListener(`input`, () => renderSidebarNavigation());
  search.addEventListener(`keydown`, (event) => {
    if (event.key !== `Enter` || event.isComposing || !search.value.trim()) return;
    event.preventDefault();
    document.querySelector(`.nav-search-results a`)?.click();
  });
}
function Qb(e) {
  const toggle = e.target.closest(`.nav-toggle`);
  if (toggle) {
    const isOpen = toggle.getAttribute(`aria-expanded`) === `true`;
    const panel = document.getElementById(toggle.getAttribute(`aria-controls`));
    toggle.setAttribute(`aria-expanded`, String(!isOpen));
    panel.inert = isOpen;
    const expanded = sidebarDisclosureState();
    expanded[toggle.dataset.navGroup] = !isOpen;
    try {
      localStorage.setItem(zb, JSON.stringify(expanded));
    } catch {}
    return;
  }
  const sidebarLink = e.target.closest(`#sidebar a[href^="#"]`);
  if (sidebarLink && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
    document.querySelector(`#sidebar-page-search`).value = ``;
    if (sidebarLink.getAttribute(`href`) === location.hash) {
      e.preventDefault();
      renderSidebarNavigation();
      sidebarController.close(!1);
      document.querySelector(`#app-main`)?.focus({ preventScroll: true });
    }
  }
  let n = e.target.closest(`[data-popover-trigger]`);
  if (n) {
    (e.stopPropagation(), tx(n.dataset.popoverTrigger));
    return;
  }
  if (!e.target.closest(`.popover`)) ex();
}
function $b(e) {
  sidebarController.trapFocus(e);
  if (e.key !== `Escape` || e.defaultPrevented) return;
  const search = document.querySelector(`#sidebar-page-search`);
  if (e.target === search && search.value) {
    e.preventDefault();
    search.value = ``;
    renderSidebarNavigation();
    return;
  }
  if (document.querySelector(`.popover.open`)) {
    ex(!0);
    return;
  }
  sidebarController.close(!0);
}
function ex(e = !1) {
  let t = openPopoverTrigger;
  (document.querySelectorAll(`.popover.open`).forEach((e) => {
    (e.classList.remove(`open`), e.setAttribute(`aria-hidden`, `true`));
  }),
    document
      .querySelectorAll(`[data-popover-trigger]`)
      .forEach((e) => e.setAttribute(`aria-expanded`, `false`)),
    (openPopoverTrigger = null),
    e && t?.focus());
}
function tx(e) {
  let t = document.querySelector(`[data-popover="${e}"]`),
    n = document.querySelector(`[data-popover-trigger="${e}"]`),
    r = !t.classList.contains(`open`);
  (ex(!1),
    r &&
      (e === `notifications` ? nx(t) : rx(t),
      t.classList.add(`open`),
      t.setAttribute(`aria-hidden`, `false`),
      n.setAttribute(`aria-expanded`, `true`),
      (openPopoverTrigger = n),
      Db(t)));
}
function nx(e) {
  let t = S.list(`notifications`).slice(0, 8);
  ((e.innerHTML = `<div class="popover-header"><div><strong>PMS warnings</strong><span>${t.filter((e) => !e.read).length} unread</span></div><button class="text-button" data-read-all ${t.some((e) => !e.read) ? `` : `disabled`}>Mark all read</button></div><div class="notification-list">${t.length ? t.map((e, t) => `<button type="button" class="notification-item notification-${notificationTone(e)} ${e.read ? `` : `unread`}" style="--notification-index:${t}" data-notification="${e.id}" data-route="${e.route || `dashboard`}"><span class="notification-dot"></span><span><strong>${$(e.title)}</strong><small>${$(e.message)}</small><time>${Eb(e.createdAt, !0)}</time></span>${Ob(`chevron-right`)}</button>`).join(``) : Lb(`PMS schedules are clear`, `No PMS warnings require attention right now.`, `bell-off`)}</div>`),
    e.querySelector(`[data-read-all]`)?.addEventListener(`click`, (t) => {
      let n = [...e.querySelectorAll(`.notification-item.unread`)];
      if (!n.length) return;
      t.currentTarget.disabled = !0;
      n.forEach((e, t) => {
        e.style.setProperty(`--notification-index`, t);
        e.classList.add(`notification-marking-read`);
      });
      let r = matchMedia(`(prefers-reduced-motion: reduce)`).matches ? 0 : 230;
      setTimeout(() => {
        (S.markNotificationsRead(),
          ix(),
          nx(e),
          showToast(`All notifications marked as read.`, `info`, {
            duration: 3200,
          }));
      }, r);
    }),
    e.querySelectorAll(`[data-notification]`).forEach((t) =>
      t.addEventListener(`click`, () => {
        if (t.classList.contains(`notification-opening`)) return;
        t.classList.add(`notification-opening`);
        let n = matchMedia(`(prefers-reduced-motion: reduce)`).matches
          ? 0
          : 170;
        setTimeout(() => {
          (S.markNotificationsRead(t.dataset.notification),
            ex(),
            qb(t.dataset.route),
            ix());
        }, n);
      }),
    ));
}

function rx(e) {
  let t = currentSignedInUser();
  ((e.innerHTML = `<div class="profile-summary"><span class="avatar large">${$(t.initials)}</span><div><strong>${$(t.name)}</strong><span>${$(t.email)}</span></div></div><a href="#profile" class="popover-link">${Ob(`user-round`)} My profile</a><button type="button" class="popover-link danger-text" data-logout>${Ob(`log-out`)} Sign out</button>`),
    e.querySelector(`[data-logout]`)?.addEventListener(`click`, () => {
      (ex(),
        Nb({
          title: `Sign out?`,
          message: `You will return to the AMS sign-in page.`,
          confirmText: `Sign out`,
          onConfirm: async () => {
            await D();
            location.replace(`index.php`);
          },
        }));
    }));
}
function ix() {
  let e = S.list(`notifications`).filter((e) => !e.read).length,
    t = document.querySelector(`.notification-count`);
  (t && t.remove(),
    e &&
      document
        .querySelector(`.notification-button`)
        ?.insertAdjacentHTML(
          `beforeend`,
          `<span class="notification-count">${e}</span>`,
        ));
}
function ax(e, t, n = ``) {
  return `<header class="page-header"><div class="page-heading"><div><p class="eyebrow">${$(routeSectionLabel())}</p><h1>${$(e)}</h1><p>${$(t)}</p></div>${n ? `<div class="page-actions">${n}</div>` : ``}</div></header>`;
}
function routeSectionLabel(name = Kb().name, params = Kb().params) {
  if (name === `profile`) return `Account`;
  const page = sidebarDestination({ name, params });
  for (const section of navigationSections) {
    for (const item of section.items) {
      if (item.route === page) return section.label;
      if (item.children?.some(([route]) => route === page)) return item.label;
    }
  }
  return `Asset Management System`;
}
function ox() {
  document.querySelector(`.modal-layer`) ||
    document.body.classList.remove(`modal-open`);
  (Bb(), (Bb = () => {}));
  let { name: e, params: t } = Kb(),
    r = !canAccessRoute(e);
  if (r) {
    ((e = firstAuthorizedRoute() || `profile`),
      (t = new URLSearchParams()),
      history.replaceState(null, ``, `#${e}`));
  }
  let n = jx[e] || jx.profile;
  ((document.title = `${Ub[e] || `Dashboard`} · AMS`),
    renderSidebarNavigation({ name: e, params: t }),
    (document.querySelector(`[data-section-context]`).textContent =
      routeSectionLabel(e, t)),
    (document.querySelector(`[data-page-context]`).textContent =
      Ub[e] || `Dashboard`),
    n(t),
    playPageEntrance(),
    r &&
      kb(
        `That page is hidden because your account does not have permission.`,
        `error`,
      ),
    Db(),
    ex(),
    sidebarController.close(!1),
    document.querySelector(`#app-main`)?.focus({ preventScroll: !0 }),
    window.scrollTo(0, 0),
    requestAnimationFrame(() => window.scrollTo(0, 0)),
    (Vb = () => ox()));
}
function sx(e) {
  return S.list(e).map((e) => ({ value: e.id, label: e.name }));
}
function cx(e) {
  return {
    ...e,
    category: S.resolve(`categories`, e.categoryId),
    status: S.resolve(`statuses`, e.statusId),
    department: S.resolve(`departments`, e.departmentId),
    supplier: S.resolve(`suppliers`, e.supplierId),
    provider: S.resolve(`providers`, e.providerId),
    risk: S.resolve(`riskCodes`, e.riskCodeId),
  };
}
function lx(e, t, n, r, i = `blue`) {
  return `<article class="stat-card stat-${i}"><div class="stat-icon">${Ob(r)}</div><div><span>${$(e)}</span><strong>${$(t)}</strong><small>${$(n)}</small></div></article>`;
}
