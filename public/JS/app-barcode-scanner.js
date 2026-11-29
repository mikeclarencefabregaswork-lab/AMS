/**
 * Handheld USB/Bluetooth barcode scanner and manual lookup workflows.
 * Readers are expected to operate in keyboard (HID) mode and append Enter.
 */
function renderBarcodeScanner() {
  return `<section class="panel barcode-lookup-panel handheld-lookup-panel">
      <div class="panel-header"><div><p class="eyebrow">ASSET LOOKUP</p><h2>Handheld barcode scanner</h2><p>Connect a USB or Bluetooth reader in keyboard (HID) mode, then scan an asset label.</p></div><span class="panel-icon">${Ob(`scan-barcode`)}</span></div>
      <div class="handheld-scanner-workflow">
        <div class="handheld-scanner-ready" data-scanner-focus-region role="button" tabindex="0" aria-controls="asset-lookup-input" aria-describedby="asset-lookup-status">
          <span class="handheld-scanner-icon">${Ob(`scan-barcode`)}</span>
          <div><span class="eyebrow">SCAN INPUT</span><h3>Scan field is focused</h3><p>This does not indicate a detected scanner. Connect a reader, then scan or enter an Asset ID manually.</p></div>
          <span class="handheld-ready-badge"><i></i> Input ready</span>
        </div>
        <form class="barcode-lookup-form handheld-reader-form" data-barcode-lookup>
          <label class="field" for="asset-lookup-input"><span>Scanned Asset ID or serial number</span><input id="asset-lookup-input" type="search" name="barcode" placeholder="Waiting for scan…" autocomplete="off" spellcheck="false" aria-describedby="asset-lookup-status"></label>
          <div class="barcode-tool-actions"><button class="button secondary" type="button" data-scanner-focus>${Ob(`scan-barcode`)} Focus scanner field</button><button class="button primary" type="submit">${Ob(`search`)} Search manually</button></div>
        </form>
        <div class="handheld-scanner-help"><span>${Ob(`hard-drive`)} USB or Bluetooth HID mode</span><span>${Ob(`circle-check`)} Enter/Return suffix enabled</span><span>${Ob(`barcode`)} Works like keyboard input</span></div>
      </div>
      <p class="barcode-status" id="asset-lookup-status" data-barcode-status role="status" aria-live="polite">The scan field is focused. Browsers cannot detect whether a keyboard-mode scanner is connected.</p>
    </section>`;
}

function renderAssetLookupPage() {
  let e = document.querySelector(`#app-main`);
  ((e.innerHTML = `${ax(
    `Asset Lookup`,
    `Find hospital equipment using a handheld barcode scanner, Asset ID, or serial number.`,
    ``,
  )}${renderBarcodeScanner()}`),
    bindBarcodeScanner(e));
}

function findAssetByBarcode(e) {
  let t = String(e || ``).trim();
  if (!t) return null;
  try {
    let e = new URL(t, location.href),
      n = new URLSearchParams(e.hash.split(`?`)[1] || e.search).get(`id`);
    n && (t = n);
  } catch (_e) {}
  try {
    t = decodeURIComponent(t);
  } catch (_e) {}
  t = t.trim().toLowerCase();
  return (
    S.list(`assets`).find((e) =>
      [e.id, e.assetId, e.serial].some(
        (e) =>
          String(e || ``)
            .trim()
            .toLowerCase() === t,
      ),
    ) || null
  );
}

function barcodePatternWidths(e) {
  return [...F[e]].map((e) => e.toLowerCase().charCodeAt(0) - 96);
}

function barcodePatternError(e, t, n) {
  if (t + n.length > e.length) return Infinity;
  let r = n.reduce((e, t) => e + t, 0),
    i = e.slice(t, t + n.length).reduce((e, t) => e + t, 0) / r;
  return (
    n.reduce((r, a, o) => r + Math.abs(e[t + o] / (a * i) - 1), 0) / n.length
  );
}

function decodeCode128Runs(e) {
  let t = barcodePatternWidths(104),
    n = barcodePatternWidths(106);
  for (let r = 0; r + 25 <= e.length; r += 2) {
    if (barcodePatternError(e, r, t) > 0.34) continue;
    let i = [104],
      a = r + 6;
    while (a + 7 <= e.length && i.length < 100) {
      if (i.length >= 3 && barcodePatternError(e, a, n) <= 0.18) {
        let e = i[i.length - 1],
          t =
            (104 + i.slice(1, -1).reduce((e, t, n) => e + t * (n + 1), 0)) %
            103;
        if (e !== t) break;
        let r = i.slice(1, -1);
        if (r.some((e) => e < 0 || e > 95)) break;
        return r.map((e) => String.fromCharCode(e + 32)).join(``);
      }
      let o = -1,
        s = Infinity;
      for (let t = 0; t <= 105; t++) {
        let n = barcodePatternError(e, a, barcodePatternWidths(t));
        n < s && ((s = n), (o = t));
      }
      if (s > 0.38) break;
      (i.push(o), (a += 6));
    }
  }
  return null;
}

function barcodeLineRuns(e) {
  if (e.length < 40) return [];
  let t = [...e].sort((e, t) => e - t),
    n = t[Math.floor(t.length * 0.12)],
    r = t[Math.floor(t.length * 0.88)],
    i = n + (r - n) * 0.48;
  if (r - n < 45) return [];
  let a = e.map((e) => e < i),
    o = [];
  for (let e = 1; e < a.length - 1; e++)
    a[e - 1] === a[e + 1] && a[e] !== a[e - 1] && (a[e] = a[e - 1]);
  let s = a.findIndex(Boolean);
  if (s < 0) return [];
  let c = a.length - 1;
  for (; c > s && !a[c]; c--);
  let l = a[s],
    u = 1;
  for (let e = s + 1; e <= c; e++)
    a[e] === l ? (u += 1) : (o.push(u), (u = 1), (l = a[e]));
  return (o.push(u), o);
}

function decodeCode128Source(e) {
  let t = e.videoWidth || e.naturalWidth || e.width || e.displayWidth || 0,
    n = e.videoHeight || e.naturalHeight || e.height || e.displayHeight || 0;
  if (!t || !n) return null;
  let r = Math.min(1600 / Math.max(t, n), Math.max(1, 1200 / Math.max(t, n))),
    i = document.createElement(`canvas`);
  ((i.width = Math.max(1, Math.round(t * r))),
    (i.height = Math.max(1, Math.round(n * r))));
  let a = i.getContext(`2d`, { willReadFrequently: !0 });
  ((a.imageSmoothingEnabled = !1),
    a.drawImage(e, 0, 0, i.width, i.height),
    (e = a.getImageData(0, 0, i.width, i.height).data));
  let o = (t, n, r) => {
      let a = [],
        o = r ? i.height : i.width;
      for (let s = 0; s < o; s++) {
        let o = 0,
          c = 0;
        for (let l = -2; l <= 2; l++) {
          let u = r ? Math.max(0, Math.min(i.width - 1, t + l)) : s,
            d = r ? s : Math.max(0, Math.min(i.height - 1, n + l)),
            f = (d * i.width + u) * 4;
          ((o += e[f] * 0.299 + e[f + 1] * 0.587 + e[f + 2] * 0.114), (c += 1));
        }
        a.push(o / c);
      }
      return a;
    },
    s = [0.16, 0.24, 0.32, 0.4, 0.5, 0.6, 0.68, 0.76, 0.84];
  for (let e of s) {
    let t = o(0, Math.round(i.height * e), !1);
    for (let e of [t, [...t].reverse()]) {
      let t = decodeCode128Runs(barcodeLineRuns(e));
      if (t) return t;
    }
  }
  for (let e of s) {
    let t = o(Math.round(i.width * e), 0, !0);
    for (let e of [t, [...t].reverse()]) {
      let t = decodeCode128Runs(barcodeLineRuns(e));
      if (t) return t;
    }
  }
  return null;
}

async function createBarcodeDetector() {
  let e = null;
  if (`BarcodeDetector` in window)
    try {
      let t = [`code_128`, `code_39`, `ean_13`, `ean_8`, `qr_code`];
      if (typeof BarcodeDetector.getSupportedFormats === `function`) {
        let e = await BarcodeDetector.getSupportedFormats();
        t = t.filter((t) => e.includes(t));
      }
      e = t.length
        ? new BarcodeDetector({ formats: t })
        : new BarcodeDetector();
    } catch (_e) {}
  return {
    async detect(t) {
      if (e)
        try {
          let n = await e.detect(t);
          if (n.length) return n;
        } catch (_e) {}
      let n = decodeCode128Source(t);
      return n ? [{ rawValue: n, format: `code_128` }] : [];
    },
  };
}

function openAssetSearchScanner(onMatch) {
  let modal = null,
    status = null,
    readerInput = null;
  let setStatus = (message, isError = !1) => {
      if (!status) return;
      ((status.textContent = message),
        status.classList.toggle(`error`, isError));
    },
    useScannedValue = (value) => {
      let asset = findAssetByBarcode(value);
      if (!asset) {
        (setStatus(
          value
            ? `No asset matches “${String(value).trim()}”. Check the barcode and try again.`
            : `Scan a barcode or enter an Asset ID.`,
          !0,
        ),
          readerInput?.focus(),
          readerInput?.select());
        return !1;
      }
      (setStatus(`Matched ${asset.assetId}. Adding it to the search bar…`),
        onMatch?.(asset),
        jb());
      return !0;
    };

  modal = Mb({
    title: `Handheld barcode scanner`,
    description: `Connect a USB or Bluetooth scanner in keyboard (HID) mode.`,
    content: `<div class="barcode-search-modal handheld-search-modal">
      <div class="handheld-scanner-ready" data-search-scanner-focus role="button" tabindex="0" aria-controls="search-scanner-input" aria-describedby="search-scanner-status">
        <span class="handheld-scanner-icon">${Ob(`scan-barcode`)}</span>
        <div><span class="eyebrow">SCAN INPUT</span><h3>Scan field is focused</h3><p>This does not mean a scanner was detected. Connect a reader, then scan the asset label.</p></div>
        <span class="handheld-ready-badge"><i></i> Input ready</span>
      </div>
      <form class="barcode-reader-form handheld-reader-form" data-search-reader-form>
        <label class="field" for="search-scanner-input"><span>Scanned Asset ID</span><input id="search-scanner-input" type="search" name="barcode" placeholder="Waiting for scan…" autocomplete="off" spellcheck="false" aria-describedby="search-scanner-status"></label>
        <button class="button primary" type="submit">${Ob(`search`)} Search manually</button>
      </form>
      <div class="handheld-scanner-help"><span>${Ob(`hard-drive`)} Keyboard (HID) mode</span><span>${Ob(`circle-check`)} Enter suffix enabled</span></div>
      <p class="barcode-status" id="search-scanner-status" data-search-reader-status role="status" aria-live="polite">The scan field is focused. Scanner hardware is not detected by the browser.</p>
    </div>`,
    cancelText: `Cancel scan`,
    size: `normal`,
  });
  ((status = modal.querySelector(`[data-search-reader-status]`)),
    (readerInput = modal.querySelector(`[data-search-reader-form] input`)));
  modal
    .querySelector(`.modal-card`)
    ?.classList.add(`barcode-search-modal-card`);
  modal
    .querySelector(`[data-search-reader-form]`)
    .addEventListener(`submit`, (event) => {
      (event.preventDefault(),
        useScannedValue(new FormData(event.currentTarget).get(`barcode`)));
    });
  modal
    .querySelector(`[data-search-scanner-focus]`)
    .addEventListener(`click`, () => {
      (readerInput.focus(),
        readerInput.select(),
        setStatus(
          `The scan field is focused. Scanner hardware is not detected by the browser.`,
        ));
    });
  modal
    .querySelector(`[data-search-scanner-focus]`)
    .addEventListener(`keydown`, (event) => {
      if (![`Enter`, ` `].includes(event.key)) return;
      (event.preventDefault(),
        readerInput.focus(),
        readerInput.select(),
        setStatus(
          `The scan field is focused. Scanner hardware is not detected by the browser.`,
        ));
    });
  readerInput.addEventListener(`input`, () =>
    setStatus(
      readerInput.value
        ? `Receiving scanner input…`
        : `The scan field is focused. Scanner hardware is not detected by the browser.`,
    ),
  );
  requestAnimationFrame(() => readerInput.focus());
}

function bindBarcodeScanner(e) {
  window.amsBarcodeScannerCleanup?.();
  let t = e.querySelector(`[data-barcode-status]`),
    n = e.querySelector(`[data-barcode-lookup] input`),
    c = ``,
    l = 0,
    g = (e, n = !1) => {
      ((t.textContent = e), t.classList.toggle(`error`, n));
    },
    u = (e, n = !1) => {
      let r = findAssetByBarcode(e);
      if (!r) {
        g(
          e
            ? `No asset matches “${String(e).trim()}”. Check the ID and try again.`
            : `Enter or scan an asset ID or serial number.`,
          !!e,
        );
        return !1;
      }
      return (
        g(`Matched ${r.assetId}. Opening asset details…`),
        n && kb(`Barcode matched ${r.assetId}.`),
        (location.hash = `asset-details?id=${encodeURIComponent(r.id)}`),
        !0
      );
    },
    p = (n) => {
      if (!e.isConnected) {
        h();
        return;
      }
      if (n.target.matches(`input, textarea, select, [contenteditable=true]`))
        return;
      let r = performance.now();
      if (n.key === `Enter`) {
        c.length >= 3 && (n.preventDefault(), u(c, !0));
        c = ``;
        return;
      }
      if (n.key.length === 1 && !n.ctrlKey && !n.altKey && !n.metaKey)
        ((c = r - l < 100 ? c + n.key : n.key), (l = r));
    },
    h = () => {
      (document.removeEventListener(`keydown`, p),
        window.removeEventListener(`hashchange`, h),
        window.amsBarcodeScannerCleanup === h &&
          (window.amsBarcodeScannerCleanup = null));
    };
  (e.querySelector(`[data-barcode-lookup]`).addEventListener(`submit`, (e) => {
    (e.preventDefault(), u(new FormData(e.currentTarget).get(`barcode`), !0));
  }),
    e.querySelector(`[data-scanner-focus]`).addEventListener(`click`, () => {
      (n.focus(),
        n.select(),
        (t.textContent = `The scan field is focused. Scan a label or type an ID, then press Enter.`),
        t.classList.remove(`error`));
    }),
    e
      .querySelector(`[data-scanner-focus-region]`)
      .addEventListener(`click`, () => {
        (n.focus(),
          n.select(),
          g(
            `The scan field is focused. Scanner hardware is not detected by the browser.`,
          ));
      }),
    e
      .querySelector(`[data-scanner-focus-region]`)
      .addEventListener(`keydown`, (event) => {
        if (![`Enter`, ` `].includes(event.key)) return;
        (event.preventDefault(),
          n.focus(),
          n.select(),
          g(
            `The scan field is focused. Scanner hardware is not detected by the browser.`,
          ));
      }),
    n.addEventListener(`input`, () =>
      g(
        n.value
          ? `Receiving scanner input… Press Enter to search.`
          : `The scan field is focused. Scanner hardware is not detected by the browser.`,
      ),
    ),
    document.addEventListener(`keydown`, p),
    window.addEventListener(`hashchange`, h, { once: !0 }),
    (window.amsBarcodeScannerCleanup = h),
    requestAnimationFrame(() => n.focus()),
    Db(e));
}
