/**
 * User rights and profile pages.
 * Split from the original monolithic application bundle; load order is defined in app.php.
 */
function editUserRights(e = null) {
  let t = [
      { value: `System Administrator`, label: `System Administrator` },
      { value: `Department Manager`, label: `Department Manager` },
      { value: `Asset Custodian`, label: `Asset Custodian` },
      { value: `Viewer`, label: `Viewer` },
    ],
    n = Array.isArray(e?.permissions)
      ? e.permissions
      : [`dashboard`, `assets.view`],
    r = Mb({
      title: e ? `Edit user and rights` : `Add user and rights`,
      description: `Permissions apply to records belonging to the assigned department.`,
      size: `large`,
      confirmText: e ? `Save user rights` : `Create user`,
      editForm: e ? `#user-rights-form` : null,
      content: `<form id="user-rights-form" class="form-grid two-columns">${Pb({ label: `Full name`, name: `name`, value: e?.name, required: !0 })}${Pb({ label: `Username`, name: `username`, value: e?.username, required: !0 })}${Pb({ label: `Password`, name: `password`, type: `password`, required: !e, help: e ? `Leave blank to keep the current password.` : `Use at least 8 characters.` })}${Pb({ label: `Email address`, name: `email`, value: e?.email, type: `email`, required: !0 })}${Pb({ label: `Department`, name: `departmentId`, value: e?.departmentId, options: sx(`departments`), required: !0 })}${Pb({ label: `Role`, name: `role`, value: e?.role || `Viewer`, options: t, required: !0 })}${Pb(
        {
          label: `Account status`,
          name: `status`,
          value: e?.active === !1 ? `inactive` : `active`,
          options: [
            { value: `active`, label: `Active` },
            { value: `inactive`, label: `Inactive` },
          ],
          required: !0,
        },
      )}<fieldset class="rights-fieldset"><legend>Department permissions</legend><div class="rights-tools"><p>Select what this user can do inside the assigned department.</p><div><button class="text-button" type="button" data-rights-all>Select all</button><button class="text-button" type="button" data-rights-clear>Clear</button></div></div><div class="rights-grid">${userRightsPermissions.map(([e, t, r]) => `<label class="right-option"><input type="checkbox" name="permissions" value="${e}" ${n.includes(e) ? `checked` : ``}><span><strong>${$(t)}</strong><small>${$(r)}</small></span></label>`).join(``)}</div></fieldset></form>`,
      onConfirm: (t) => {
        let n = t.querySelector(`#user-rights-form`);
        if (!n.reportValidity()) return !1;
        let r = new FormData(n),
          a = String(r.get(`password`) || ``),
          i = {
            name: String(r.get(`name`)).trim(),
            username: String(r.get(`username`)).trim(),
            email: String(r.get(`email`)).trim(),
            departmentId: r.get(`departmentId`),
            role: r.get(`role`),
            active: r.get(`status`) === `active`,
            permissions: r.getAll(`permissions`),
          };
        if (a && a.length < 8)
          throw Error(`Password must contain at least 8 characters.`);
        if (a) i.password = a;
        if (i.role === `System Administrator`)
          i.permissions = userRightsPermissions.map(([e]) => e);
        if (!i.permissions.length)
          throw Error(`Select at least one permission for this user.`);
        if (
          S.list(`users`).some(
            (t) =>
              t.id !== e?.id &&
              (String(t.username).toLowerCase() === i.username.toLowerCase() ||
                String(t.email).toLowerCase() === i.email.toLowerCase()),
          )
        )
          throw Error(`The username or email address is already assigned.`);
        i.initials = i.name
          .split(/\s+/)
          .map((e) => e[0])
          .join(``)
          .slice(0, 2)
          .toUpperCase();
        let o = e
          ? S.update(`users`, e.id, i, {
              module: `User and Rights`,
              label: `User rights`,
            })
          : S.create(`users`, i, {
              module: `User and Rights`,
              label: `User rights`,
            });
        (markRecordSaved(o.id),
          kb(e ? `User rights updated.` : `User created.`),
          canAccessRoute(`user-rights`) ? renderUserRights() : ox());
      },
    }),
    i = r.querySelector(`#user-rights-form`);
  const setPermissionsChecked = (checked) => {
    i.querySelectorAll(`[name=permissions]`).forEach((field) => {
      field.checked = checked;
    });
    i.dispatchEvent(new Event(`change`));
  };
  r.querySelector(`[data-rights-all]`).addEventListener(`click`, () => setPermissionsChecked(true));
  r.querySelector(`[data-rights-clear]`).addEventListener(`click`, () => setPermissionsChecked(false));
  i.elements.role.addEventListener(`change`, () => {
    if (i.elements.role.value === `System Administrator`) setPermissionsChecked(true);
  });
}
function renderUserRights() {
  let e = document.querySelector(`#app-main`),
    t = ``,
    n = ``,
    pagination = AMSTablePagination.createState(`user-rights`),
    r = () => {
      let database = S.snapshot(),
        departmentMap = new Map(
          (database.departments || []).map((department) => [
            department.id,
            department.name || `—`,
          ]),
        ),
        i = (database.users || []).map((user) => ({
          ...user,
          department: departmentMap.get(user.departmentId) || `—`,
        })),
        a = i.filter(
          (e) =>
            (!n || e.departmentId === n) &&
            (!t ||
              [e.name, e.username, e.email, e.role, e.department].some((e) =>
                String(e || ``)
                  .toLowerCase()
                  .includes(t),
              )),
        ),
        pageData = AMSTablePagination.paginate(a, pagination),
        o = i.filter((e) => e.active !== !1).length,
        s = new Set(i.map((e) => e.departmentId).filter(Boolean)).size;
      ((e.innerHTML = `${ax(`User and Rights`, `Assign users to departments and control what they can access.`, `<button class="button primary" type="button" data-add-user>${Ob(`plus`)} Add user</button>`)}<section class="rights-summary"><article><span>${Ob(`user-round`)}</span><div><small>Total users</small><strong>${i.length}</strong></div></article><article><span>${Ob(`shield-check`)}</span><div><small>Active users</small><strong>${o}</strong></div></article><article><span>${Ob(`building-2`)}</span><div><small>Departments covered</small><strong>${s}</strong></div></article></section><section class="panel table-panel mobile-card-table user-rights-table-panel"><div class="table-toolbar"><div class="filter-row"><label class="search-control">${Ob(`search`)}<input type="search" value="${$(t)}" placeholder="Search users" aria-label="Search users"></label><label class="compact-select"><span class="sr-only">Filter by department</span><select data-user-department><option value="">All departments</option>${sx(
        `departments`,
      )
        .map(
          (e) =>
            `<option value="${e.value}" ${e.value === n ? `selected` : ``}>${$(e.label)}</option>`,
        )
        .join(
          ``,
        )}</select></label></div><span class="table-result-count" aria-live="polite">${a.length} of ${i.length} users</span></div>${t || n ? `<div class="filter-chips" aria-label="Active filters">${t ? `<button type="button" data-clear-user-filter="search"><span>Search</span>${$(t)}${Ob(`x`)}</button>` : ``}${n ? `<button type="button" data-clear-user-filter="department"><span>Department</span>${$(departmentMap.get(n) || `—`)}${Ob(`x`)}</button>` : ``}</div>` : ``}<div class="table-scroll" tabindex="0" aria-label="User permission records"><table class="data-table user-rights-table"><thead><tr><th>User</th><th>Username</th><th>Department</th><th>Role</th><th>Status</th><th>Permissions</th><th class="actions-column">Actions</th></tr></thead><tbody>${pageData.rows.map((e) => `<tr data-record-id="${$(e.id)}"><td class="primary-cell" data-label="User"><div class="user-cell"><span class="avatar">${$(e.initials || `U`)}</span><span><strong>${$(e.name)}</strong><small>${$(e.email)}</small></span></div></td><td data-label="Username">${$(e.username || `—`)}</td><td data-label="Department">${$(e.department)}</td><td data-label="Role"><span class="role-chip">${$(e.role)}</span></td><td data-label="Status">${Ib(e.active === !1 ? `Inactive` : `Active`)}</td><td data-label="Permissions"><span class="rights-count">${Array.isArray(e.permissions) ? e.permissions.length : 0} granted</span></td><td data-label="Actions"><div class="row-actions"><button class="icon-button" type="button" data-edit-user="${e.id}" aria-label="Edit rights for ${$(e.name)}">${Ob(`shield-check`)}</button><button class="icon-button danger-text" type="button" data-delete-user="${e.id}" aria-label="Delete ${$(e.name)}" ${e.id === `user-admin` ? `disabled title="The primary administrator cannot be deleted"` : ``}>${Ob(`trash-2`)}</button></div></td></tr>`).join(``) || `<tr class="empty-table-row"><td colspan="7">${Lb(`No matching users`, `Adjust the search or department filter.`, `user-round`)}</td></tr>`}</tbody></table></div><footer class="table-footer table-pagination" data-user-pagination></footer></section>`),
        AMSTablePagination.mount(
          e.querySelector(`[data-user-pagination]`),
          pageData,
          pagination,
          r,
          { label: `users` },
        ),
        e
          .querySelector(`[data-add-user]`)
          .addEventListener(`click`, () => editUserRights()),
        e.querySelector(`input[type=search]`).addEventListener(`input`, (e) => {
          ((t = e.target.value.toLowerCase().trim()),
            AMSTablePagination.reset(pagination),
            r());
        }),
        e
          .querySelector(`[data-user-department]`)
          .addEventListener(`change`, (e) => {
            ((n = e.target.value), AMSTablePagination.reset(pagination), r());
          }),
        e.querySelectorAll(`[data-clear-user-filter]`).forEach((control) =>
          control.addEventListener(`click`, () => {
            if (control.dataset.clearUserFilter === `search`) t = ``;
            if (control.dataset.clearUserFilter === `department`) n = ``;
            AMSTablePagination.reset(pagination);
            r();
          }),
        ),
        e
          .querySelectorAll(`[data-edit-user]`)
          .forEach((e) =>
            e.addEventListener(`click`, () =>
              editUserRights(S.get(`users`, e.dataset.editUser)),
            ),
          ),
        e.querySelectorAll(`[data-delete-user]:not([disabled])`).forEach((e) =>
          e.addEventListener(`click`, () => {
            let t = S.get(`users`, e.dataset.deleteUser);
            Nb({
              title: `Delete user?`,
              message: `${t.name} will lose the saved department permission profile.`,
              onConfirm: () => {
                (S.remove(`users`, t.id, {
                  module: `User and Rights`,
                  label: `User rights`,
                }),
                  kb(`User deleted.`),
                  r());
              },
            });
          }),
        ),
        Db(e));
    };
  r();
}
async function saveProfile(form, setSaving) {
  const submit = form.querySelector(`button[type="submit"]`);
  if (submit.disabled || !form.reportValidity()) return;

  const { name, email } = Fb(form);
  const label = submit.innerHTML;
  setSaving(true);
  submit.textContent = `Saving…`;

  try {
    await S.waitForSave().catch(() => null);
    const response = await fetch(
      `${window.__AMS_API_BASE__ || `api`}/profile.php`,
      {
        method: `PUT`,
        credentials: `same-origin`,
        headers: {
          "Content-Type": `application/json`,
          "X-CSRF-Token": window.__AMS_CSRF_TOKEN__ || ``,
        },
        body: JSON.stringify({ name, email }),
      },
    );
    const result = await response.json().catch(() => ({}));
    if (response.status === 401) {
      location.replace(`index.php?reason=session`);
      return;
    }
    if (!response.ok || !result.ok) {
      throw Error(result.error || `The profile could not be saved. Please try again.`);
    }

    const database = S.snapshot();
    const index = database.users.findIndex((user) => user.id === result.profile.id);
    if (index === -1) database.users.push(result.profile);
    else database.users[index] = result.profile;
    if (result.audit) database.audits = [result.audit, ...database.audits].slice(0, 500);
    window.__AMS_SESSION__ = result.user;
    S.replaceState(database);

    const trigger = document.querySelector(`.profile-trigger`);
    trigger.querySelector(`.avatar`).textContent = result.profile.initials;
    trigger.querySelector(`strong`).textContent = result.profile.name;
    const route = Kb().name;
    if (route === `profile`) {
      renderProfile();
      document.querySelector(`#profile-form [name="name"]`)?.focus({ preventScroll: true });
    } else if (route === `user-rights`) {
      renderUserRights();
    }
    kb(`Profile updated.`);
  } catch (error) {
    kb(error.message || `The profile could not be saved. Please try again.`, `error`);
  } finally {
    if (submit.isConnected) {
      submit.innerHTML = label;
      Db(submit);
      setSaving(false);
    }
  }
}

function renderProfile() {
  let e = currentSignedInUser(),
    t = hasPermission(`database.manage`);
  const sqlBackupUrl = `${window.__AMS_API_BASE__ || `api`}/sql-backup.php`;
  const sqlBackupCard = e.active !== false && String(e.role || ``).trim().toLowerCase() === `system administrator` ? `
    <article class="panel data-transfer-zone specialized-workflow-card">
      <span class="specialized-workflow-icon">${Ob(`hard-drive`)}</span>
      <div class="specialized-workflow-copy">
        <h2>Daily SQL backup</h2>
        <p id="sql-backup-help">Includes workspace records and uploaded files. For recovery, import the SQL file into a separate MySQL database.</p>
        <p data-sql-backup-status role="status">Checking for the latest backup…</p>
      </div>
      <div class="data-transfer-actions" data-sql-backup-download hidden>
        <a class="button primary" href="${$(sqlBackupUrl)}?download=1" aria-describedby="sql-backup-help">${Ob(`download`)} Download latest SQL backup</a>
      </div>
    </article>` : ``;
  document.querySelector(`#app-main`).innerHTML =
    `${ax(`My profile`, `Update your profile and manage workspace backups.`)}<section class="profile-grid"><aside class="panel profile-card" aria-label="Signed-in account summary"><span class="avatar profile-avatar-xl">${$(e.initials)}</span><p class="eyebrow">SIGNED-IN ACCOUNT</p><h2>${$(e.name)}</h2><p>${$(e.email)}</p><span class="role-chip">${$(e.role)}</span><dl class="profile-facts"><div><dt>${Ob(`building-2`)} Department</dt><dd>${$(S.resolve(`departments`, e.departmentId) || `Unassigned`)}</dd></div><div><dt>${Ob(`hard-drive`)} Data location</dt><dd>Local MySQL database</dd></div></dl></aside><article class="panel profile-form-panel"><div class="panel-header"><div><p class="eyebrow">ACCOUNT DETAILS</p><h2>Profile information</h2><p>These details identify your actions throughout the audit history.</p></div><span class="panel-icon">${Ob(`user-round`)}</span></div><form id="profile-form" class="form-grid two-columns profile-form">${Pb({ label: `Display name`, name: `name`, value: e.name, required: !0 })}${Pb({ label: `Email`, name: `email`, type: `email`, value: e.email, required: !0 })}<label class="field system-generated-field"><span>Username</span><input name="username" type="text" autocomplete="username" value="${$(e.username)}" readonly /></label><div class="form-actions full"><button class="button primary" type="submit" disabled>${Ob(`save`)} Save profile</button></div></form></article>${t ? `<article class="panel data-transfer-zone specialized-workflow-card"><span class="specialized-workflow-icon">${Ob(`hard-drive`)}</span><div class="specialized-workflow-copy"><p class="eyebrow">DATABASE TRANSFER</p><h2>Export or restore a workspace backup</h2><p id="backup-transfer-help">Download a backup of your records or restore a previous backup.</p><div class="workflow-notice compact" role="note">${Ob(`circle-alert`)}<div><strong>Documents remain server-managed</strong><p>Backup JSON contains record metadata; uploaded document bytes remain in MySQL document storage.</p></div></div></div><div class="data-transfer-actions"><button class="button secondary" type="button" data-backup-download aria-describedby="backup-transfer-help">${Ob(`download`)} Download backup</button><button class="button primary" type="button" data-backup-restore aria-describedby="backup-transfer-help">${Ob(`upload`)} Restore backup</button><input id="backup-file-input" type="file" accept="application/json,.json" data-backup-file hidden></div></article>` : ``}${sqlBackupCard}</section>`;
  const form = document.querySelector(`#profile-form`);
  const setSaving = trackEditForm(form, form.querySelector(`button[type="submit"]`));
  form.addEventListener(`submit`, (event) => {
    event.preventDefault();
    saveProfile(form, setSaving);
  });
  const sqlBackupStatus = document.querySelector(`[data-sql-backup-status]`);
  if (sqlBackupStatus) {
    const download = document.querySelector(`[data-sql-backup-download]`);
    fetch(sqlBackupUrl, { credentials: `same-origin` })
      .then(async (response) => {
        if (!response.ok) throw Error();
        const { backup } = await response.json();
        if (!backup) {
          sqlBackupStatus.textContent = `No daily SQL backup is available yet.`;
          return;
        }
        const savedAt = new Date(backup.createdAt).toLocaleString(undefined, {
          dateStyle: `medium`,
          timeStyle: `short`,
        });
        sqlBackupStatus.textContent = `Latest backup: ${savedAt}`;
        download.hidden = false;
      })
      .catch(() => {
        sqlBackupStatus.textContent = `Could not check for daily SQL backups.`;
      });
  }
  document
    .querySelector(`[data-backup-download]`)
    ?.addEventListener(`click`, () => {
      let e = {
          format: `AMS_DATABASE_BACKUP`,
          backupVersion: 1,
          exportedAt: new Date().toISOString(),
          database: S.snapshot(),
        },
        t = new Blob([JSON.stringify(e, null, 2)], {
          type: `application/json`,
        }),
        n = URL.createObjectURL(t),
        r = document.createElement(`a`),
        i = new Date().toISOString().slice(0, 10);
      ((r.href = n),
        (r.download = `AMS-Database-Backup-${i}.json`),
        document.body.appendChild(r),
        r.click(),
        r.remove(),
        setTimeout(() => URL.revokeObjectURL(n), 1e3),
        kb(`Database backup downloaded.`));
    });
  document
    .querySelector(`[data-backup-restore]`)
    ?.addEventListener(`click`, () =>
      document.querySelector(`[data-backup-file]`)?.click(),
    );
  document
    .querySelector(`[data-backup-file]`)
    ?.addEventListener(`change`, async (e) => {
      let t = e.target.files?.[0];
      e.target.value = ``;
      if (!t) return;
      try {
        if (t.size > 25 * 1024 * 1024)
          throw Error(`The database backup must be 25 MB or smaller.`);
        let e = JSON.parse(await t.text()),
          n =
            e?.format === `AMS_DATABASE_BACKUP` && e?.backupVersion === 1
              ? e.database
              : e;
        if (!n || n.version !== 1 || !Array.isArray(n.assets))
          throw Error(`This is not a supported AMS database backup.`);
        Nb({
          title: `Restore database backup?`,
          message: `This will replace the current workspace records with ${n.assets.length} assets from ${t.name}.`,
          confirmText: `Restore backup`,
          onConfirm: () => {
            (S.restoreBackup(n),
              kb(`Database backup restored successfully.`).then(() =>
                location.reload(),
              ));
          },
        });
      } catch (e) {
        kb(e.message || `The database backup could not be read.`, `error`);
      }
    });
}
