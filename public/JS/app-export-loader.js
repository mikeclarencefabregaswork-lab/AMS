/**
 * Loads the generated Excel/PDF engines only when an export needs them.
 * Classic scripts are used so the standalone file:// workflow remains intact.
 */
const exportVendorRuntime = {
  promise: null,
  exports: null,
};

function loadExportVendorScript(source) {
  return new Promise((resolve, reject) => {
    let existing = document.querySelector(
      `script[data-export-vendor][src="${source}"]`,
    );
    if (existing?.dataset.loaded === `true`) return resolve();
    let script = existing || document.createElement(`script`);
    let handleLoad = () => {
        script.dataset.loaded = `true`;
        resolve();
      },
      handleError = () => {
        script.remove();
        reject(Error(`The export tools could not load ${source}.`));
      };
    script.addEventListener(`load`, handleLoad, { once: !0 });
    script.addEventListener(`error`, handleError, { once: !0 });
    if (!existing) {
      script.src = source;
      script.async = !1;
      script.dataset.exportVendor = ``;
      document.head.appendChild(script);
    }
  });
}

async function ensureExportVendors() {
  if (exportVendorRuntime.exports) return exportVendorRuntime.exports;
  if (!exportVendorRuntime.promise) {
    exportVendorRuntime.promise = (async () => {
      let sharedHelpers = {
        $v: window.$v,
        ey: window.ey,
        ty: window.ty,
        ny: window.ny,
        ry: window.ry,
      };
      document.dispatchEvent(
        new CustomEvent(`ams:export-tools`, {
          detail: { state: `loading`, message: `Loading export tools…` },
        }),
      );
      await loadExportVendorScript(`JS/app-vendor-excel.js`);
      await loadExportVendorScript(`JS/app-vendor-export.js`);
      let exports = { excel: window.Zv, pdf: window.Qv };
      Object.entries(sharedHelpers).forEach(([name, helper]) => {
        if (typeof helper === `function`) window[name] = helper;
      });
      if (
        typeof exports.excel !== `function` ||
        typeof exports.pdf !== `function`
      )
        throw Error(`The export tools loaded without their output handlers.`);
      exportVendorRuntime.exports = exports;
      document.dispatchEvent(
        new CustomEvent(`ams:export-tools`, {
          detail: { state: `ready`, message: `Export tools ready.` },
        }),
      );
      return exports;
    })().catch((error) => {
      exportVendorRuntime.promise = null;
      document.dispatchEvent(
        new CustomEvent(`ams:export-tools`, {
          detail: {
            state: `error`,
            message: error.message || `The export tools could not be loaded.`,
          },
        }),
      );
      throw error;
    });
  }
  return exportVendorRuntime.promise;
}

async function exportRecordsToExcel(title, columns, rows) {
  let vendors = await ensureExportVendors();
  return vendors.excel(title, columns, rows);
}

async function exportRecordsToPdf(title, columns, rows) {
  let vendors = await ensureExportVendors();
  return vendors.pdf(title, columns, rows);
}
