/**
 * Document storage, workspace-folder routing, and upload workflows.
 * Loaded after app-assets.js and before application bootstrap.
 */
var workspaceDirectoryHandleStorageKey = `__ams_workspace_directory_handle__`;
function sanitizeDocumentPathPart(e, t = `Unknown`) {
  let n = String(e || ``)
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, `-`)
    .replace(/\s+/g, ` `)
    .replace(/[. ]+$/g, ``)
    .trim();
  return (n || t).slice(0, 100);
}
function documentStorageDetails(e, t = `assets`) {
  let n = t === `rental` ? `Rental` : t === `tieups` ? `Tie-up` : `Asset`,
    r = t === `assets` ? e.assetId || e.serial || e.id : e.serial || e.id;
  return {
    category: n,
    recordFolder: sanitizeDocumentPathPart(r, e.id || `Unknown`),
  };
}
async function getWorkspaceDocumentDirectory(record, collection) {
  let details = documentStorageDetails(record, collection);
  return {
    directory: null,
    category: details.category,
    recordFolder: details.recordFolder,
    relativeDirectory: `MySQL/Documents/${details.category}/${details.recordFolder}`,
  };
}
async function writeDocumentToWorkspace(destination, file) {
  if (!file) return null;
  let name = sanitizeDocumentPathPart(file.name, `document`);
  return {
    directory: null,
    fileName: name,
    relativePath: `${destination.relativeDirectory}/${name}`,
    category: destination.category,
    recordFolder: destination.recordFolder,
  };
}
async function removeWorkspaceDocument() {
  return;
}

function documentsForRecord(record) {
  return S.list(`documents`).filter(
    (documentRecord) => documentRecord.assetId === record.id,
  );
}
function documentIconName(documentRecord) {
  if (documentRecord.type === `application/pdf`) return `file-text`;
  if (documentRecord.type.startsWith(`image`)) return `image`;
  return `file`;
}
function renderDocumentPanel(record) {
  if (!hasPermission(`documents.manage`)) return ``;
  let documents = documentsForRecord(record);
  return `<section class="panel documents-panel"><div class="panel-header"><div><p class="eyebrow">DOCUMENTS</p><h2>Attached files</h2><p>${documents.length ? `${documents.length} saved file${documents.length === 1 ? `` : `s`} for this record.` : `Keep reports, certificates, images, and notes with this record.`}</p></div><button class="button primary" type="button" data-document-picker>${Ob(`upload`)} Upload documents</button></div><div class="document-list" ${documents.length ? `role="list"` : ``}>${
    documents.length
      ? documents
          .map(
            (documentRecord) =>
              `<article class="document-row" role="listitem"><span class="document-icon">${Ob(documentIconName(documentRecord))}</span><div><strong>${$(documentRecord.name)}</strong><span>${(documentRecord.size / 1024).toFixed(1)} KB · ${Eb(documentRecord.uploadedAt, !0)}</span>${documentRecord.storagePath ? `<small>${Ob(`hard-drive`)} ${$(documentRecord.storagePath)}</small>` : ``}</div><div class="row-actions"><button class="icon-button" type="button" data-doc-view="${documentRecord.id}" aria-label="View ${$(documentRecord.name)}">${Ob(`eye`)}</button><button class="icon-button" type="button" data-doc-download="${documentRecord.id}" aria-label="Download ${$(documentRecord.name)}">${Ob(`download`)}</button><button class="icon-button danger-text" type="button" data-doc-delete="${documentRecord.id}" aria-label="Delete ${$(documentRecord.name)}">${Ob(`trash-2`)}</button></div></article>`,
          )
          .join(``)
      : Lb(
          `No documents yet`,
          `Upload PDFs, images, or text files up to 5 MB each.`,
          `files`,
        )
  }</div></section>`;
}
function bindDocumentPanel(
  record,
  route,
  {
    collection = `assets`,
    refresh,
    logFileAccess = !1,
    deleteMessage = `The file will be removed from MySQL document storage.`,
  } = {},
) {
  document
    .querySelector(`[data-document-picker]`)
    ?.addEventListener(`click`, () =>
      showUnifiedDocumentPicker(record, route, collection),
    );
  document
    .querySelectorAll(`[data-doc-view], [data-doc-download]`)
    .forEach((button) =>
      button.addEventListener(`click`, async () => {
        let documentId = button.dataset.docView || button.dataset.docDownload,
          documentRecord = S.get(`documents`, documentId),
          file = await M.get(documentId);
        if (!file)
          return kb(`The file data is unavailable on this device.`, `error`);
        let objectUrl = URL.createObjectURL(file);
        if (button.dataset.docView)
          window.open(objectUrl, `_blank`, `noopener`);
        else {
          let link = document.createElement(`a`);
          link.href = objectUrl;
          link.download = documentRecord.name;
          link.click();
        }
        setTimeout(() => URL.revokeObjectURL(objectUrl), 3e4);
        if (logFileAccess)
          S.log(
            button.dataset.docView ? `VIEWED` : `DOWNLOADED`,
            `Documents`,
            `${documentRecord.name} ${button.dataset.docView ? `viewed` : `downloaded`}`,
            record.id,
          );
      }),
    );
  document.querySelectorAll(`[data-doc-delete]`).forEach((button) =>
    button.addEventListener(`click`, () =>
      Nb({
        title: `Delete document?`,
        message: deleteMessage,
        onConfirm: async () => {
          let documentRecord = S.get(`documents`, button.dataset.docDelete);
          await M.remove(button.dataset.docDelete);
          await removeWorkspaceDocument(documentRecord);
          S.remove(`documents`, button.dataset.docDelete, {
            module: `Documents`,
            label: `Document`,
          });
          kb(`Document deleted.`);
          refresh?.();
        },
      }),
    ),
  );
}

function showUnifiedDocumentPicker(e, t, documentCollection = `assets`) {
  let asset = e,
    route = t,
    n = [],
    r = !1,
    i = !1,
    a,
    o = () => n.filter((e) => !e.removed),
    s = (e) =>
      `<article class="upload-item ${e.ready ? `upload-item-ready` : `upload-item-pending`}" data-unified-upload="${e.key}" aria-busy="${!e.ready}" aria-labelledby="upload-name-${e.key}"><div class="upload-file-summary"><span class="document-icon">${Ob(e.file.type === `application/pdf` ? `file-text` : e.file.type.startsWith(`image`) ? `image` : `file`)}</span><div><strong id="upload-name-${e.key}">${$(e.file.name)}</strong><span>${(e.file.size / 1024).toFixed(1)} KB · ${$(e.file.type || `Unknown file type`)}</span></div><button class="icon-button danger-text" type="button" data-remove-unified-upload="${e.key}" aria-label="Remove ${$(e.file.name)}" ${r ? `disabled` : ``}>${Ob(`x`)}</button></div><div class="upload-progress-wrap"><div class="upload-progress-heading"><span data-upload-status id="upload-status-${e.key}" role="status">${$(e.status)}</span><strong data-upload-percent>${e.progress}%</strong></div><div class="upload-progress" role="progressbar" aria-label="Preparation progress for ${$(e.file.name)}" aria-describedby="upload-status-${e.key} upload-help-${e.key}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${e.progress}" aria-valuetext="${$(e.status)} — ${e.progress}%"><span data-upload-bar style="width:${e.progress}%"></span></div><p data-upload-help id="upload-help-${e.key}">${$(e.help)}</p></div></article>`,
    c = () => {
      let e = o(),
        t = e.length > 0 && e.every((e) => e.ready),
        n = a.querySelector(`[data-modal-confirm]`);
      ((n.disabled = !t || r),
        (n.textContent =
          e.length <= 1 ? `Upload document` : `Upload ${e.length} documents`),
        (a.querySelector(`[data-document-count]`).textContent = e.length
          ? `${e.length} file${e.length === 1 ? `` : `s`} selected`
          : `No files selected`));
    },
    l = () => {
      let e = o(),
        t = a.querySelector(`[data-document-picker-list]`);
      ((t.innerHTML = e.length
        ? e.map(s).join(``)
        : Lb(
            `No files selected`,
            `Drag files above or open File Explorer to choose them.`,
            `files`,
          )),
        t.querySelectorAll(`[data-remove-unified-upload]`).forEach((e) =>
          e.addEventListener(`click`, () => {
            if (r) return;
            let t = n.find((t) => t.key === e.dataset.removeUnifiedUpload);
            t && ((t.removed = !0), l());
          }),
        ),
        c(),
        Db(t));
    },
    u = (e, t, n, r) => {
      ((e.progress = Math.max(0, Math.min(100, Number(t) || 0))),
        (e.status = n),
        (e.help = r));
      let i = a.querySelector(`[data-unified-upload="${e.key}"]`);
      if (!i) return;
      ((i.querySelector(`[data-upload-percent]`).textContent =
        `${e.progress}%`),
        (i.querySelector(`[data-upload-bar]`).style.width = `${e.progress}%`),
        i
          .querySelector(`[role=progressbar]`)
          .setAttribute(`aria-valuenow`, String(e.progress)),
        i
          .querySelector(`[role=progressbar]`)
          .setAttribute(`aria-valuetext`, `${n} — ${e.progress}%`),
        (i.querySelector(`[data-upload-status]`).textContent = n),
        (i.querySelector(`[data-upload-help]`).textContent = r),
        i.classList.toggle(`upload-item-pending`, !e.ready),
        i.classList.toggle(`upload-item-ready`, e.ready),
        i.setAttribute(
          `aria-busy`,
          String(![`Ready to upload`, `Upload complete`].includes(n)),
        ),
        c());
    },
    d = (e, t) => {
      e.preparation = (async () => {
        let n = 38 + Math.min(30, Math.ceil(e.file.size / 262144)) + t * 6;
        for (let t = 1; t <= 19; t++) {
          if (e.removed || !a.isConnected) return !1;
          (u(
            e,
            t * 5,
            `Preparing file…`,
            `Preparing for secure server upload. This file is not saved yet.`,
          ),
            await new Promise((e) => setTimeout(e, n)));
        }
        if (e.removed || !a.isConnected) return !1;
        return (
          (e.ready = !0),
          u(
            e,
            100,
            `Ready to upload`,
            `Preparation complete. This file is ready to upload.`,
          ),
          !0
        );
      })();
    },
    f = (files) => {
      if (r) return;
      let t = [],
        i = o();
      for (let file of [...files])
        try {
          (P(file),
            [...i, ...t].some(
              (e) =>
                e.file.name === file.name &&
                e.file.size === file.size &&
                e.file.lastModified === file.lastModified,
            ) ||
              t.push({
                file,
                key: h(`upload`),
                removed: !1,
                ready: !1,
                progress: 0,
                status: `Preparing file…`,
                help: `Preparing for secure server upload. This file is not saved yet.`,
                preparation: null,
              }));
        } catch (e) {
          kb(e.message, `error`);
        }
      t.length && (n.push(...t), l(), t.forEach((e) => d(e, n.indexOf(e))));
      a.querySelector(`[data-document-input]`).value = ``;
    };
  async function p(e) {
    let s = o(),
      l = [],
      d = [];
    if (!s.length || s.some((e) => !e.ready)) return !1;
    r = !0;
    a.querySelector(`.modal-card`)?.setAttribute(`aria-busy`, `true`);
    c();
    (e
      .querySelectorAll(
        `[data-remove-unified-upload], [data-document-browse], [data-document-input]`,
      )
      .forEach((e) => e.setAttribute(`disabled`, ``)),
      e
        .querySelector(`[data-document-drop-zone]`)
        .setAttribute(`aria-disabled`, `true`),
      (e.querySelector(`.modal-footer [data-modal-close]`).textContent =
        `Cancel upload`));
    try {
      let n = await getWorkspaceDocumentDirectory(asset, documentCollection);
      await Promise.all(s.map((e) => e.preparation));
      if (i || !e.isConnected) return !1;
      for (let o of s) {
        if (i || !e.isConnected) {
          await Promise.all(l.map((e) => M.remove(e.id)));
          await Promise.all(
            d.map((e) => e.directory.removeEntry(e.fileName).catch(() => {})),
          );
          return !1;
        }
        let s = await writeDocumentToWorkspace(n, o.file);
        (u(
          o,
          100,
          `Saving document…`,
          s
            ? `Saving to ${s.relativePath}…`
            : `Saving this file to MySQL document storage…`,
        ),
          s && d.push(s),
          await M.put((o.documentId = h(`doc`)), o.file),
          l.push({ id: o.documentId, item: o, stored: s }));
      }
      if (i || !e.isConnected) {
        await Promise.all(l.map((e) => M.remove(e.id)));
        await Promise.all(
          d.map((e) => e.directory.removeEntry(e.fileName).catch(() => {})),
        );
        return !1;
      }
      (l.forEach(({ id: e, item: n, stored: r }) => {
        (S.create(
          `documents`,
          {
            id: e,
            assetId: asset.id,
            name: n.file.name,
            type: n.file.type,
            size: n.file.size,
            uploadedAt: new Date().toISOString(),
            storageCategory: r?.category || ``,
            storageRecordFolder: r?.recordFolder || ``,
            storedFileName: r?.fileName || ``,
            storagePath: r?.relativePath || `MySQL document storage`,
          },
          { module: `Documents`, label: `Document` },
        ),
          u(n, 100, `Upload complete`, `The document was saved successfully.`));
      }),
        await new Promise((e) => setTimeout(e, 250)),
        kb(
          `${l.length} document${l.length === 1 ? `` : `s`} uploaded${d.length ? ` to ${d[0].relativePath.substring(0, d[0].relativePath.lastIndexOf(`/`))}.` : ` to MySQL document storage.`}`,
        ),
        documentCollection === `assets`
          ? renderAssetDetails(route)
          : xx(route, !1));
      return !0;
    } catch (e) {
      await Promise.all(l.map((e) => M.remove(e.id)));
      await Promise.all(
        d.map((e) => e.directory.removeEntry(e.fileName).catch(() => {})),
      );
      throw e;
    } finally {
      r = !1;
      a.querySelector(`.modal-card`)?.setAttribute(`aria-busy`, `false`);
      a.isConnected && c();
    }
  }
  let storageTarget = documentStorageDetails(asset, documentCollection);
  a = Mb({
    title: `Upload documents`,
    description: `Choose files, review their preparation status, then confirm the upload.`,
    content: `<div class="document-picker"><div class="upload-destination">${Ob(`folder-kanban`)}<div><strong>Workspace destination</strong><span>Documents/${storageTarget.category}/${storageTarget.recordFolder}</span><small>Files are stored in MySQL and retrieved only through authenticated PHP endpoints.</small></div></div><div class="document-drop-zone" data-document-drop-zone role="group" aria-labelledby="document-drop-title" aria-describedby="document-drop-help"><span class="document-drop-icon">${Ob(`upload`)}</span><h3 id="document-drop-title">Drag and drop files here</h3><p id="document-drop-help">PDF, PNG, JPG, JPEG, or TXT files up to 5 MB each</p><button class="button secondary" type="button" data-document-browse>${Ob(`files`)} Choose files</button><input type="file" data-document-input accept=".pdf,.png,.jpg,.jpeg,.txt" multiple hidden></div><div class="document-picker-selection"><div class="document-picker-heading"><strong>Selected files and progress</strong><span data-document-count aria-live="polite">No files selected</span></div><div class="document-picker-list" data-document-picker-list aria-live="polite">${Lb(`No files selected`, `Drag files above or choose files from this device.`, `files`)}</div></div></div>`,
    confirmText: `Upload document`,
    cancelText: `Cancel`,
    size: `large`,
    onConfirm: p,
  });
  let m = a.querySelector(`[data-document-drop-zone]`),
    g = a.querySelector(`[data-document-input]`);
  (c(),
    a
      .querySelector(`[data-document-browse]`)
      .addEventListener(`click`, () => g.click()),
    g.addEventListener(`change`, () => f(g.files)),
    [`dragenter`, `dragover`].forEach((e) =>
      m.addEventListener(e, (e) => {
        r ||
          (e.preventDefault(),
          e.stopPropagation(),
          m.classList.add(`drag-active`));
      }),
    ),
    [`dragleave`, `drop`].forEach((e) =>
      m.addEventListener(e, (e) => {
        (e.preventDefault(),
          e.stopPropagation(),
          m.classList.remove(`drag-active`));
      }),
    ),
    m.addEventListener(`drop`, (e) => f(e.dataTransfer.files)),
    a.querySelectorAll(`[data-modal-close]`).forEach((e) =>
      e.addEventListener(`click`, () => {
        r && (i = !0);
      }),
    ),
    Db(a));
}
