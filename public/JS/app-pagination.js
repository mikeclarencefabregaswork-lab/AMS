/**
 * Reusable table pagination for every AMS data surface.
 * Keeps only the active page in each table body while exports continue to use
 * the complete filtered collection held by the route renderer.
 */
var AMSTablePagination = (() => {
  const PAGE_SIZES = Object.freeze([10, 25, 50, 100]);

  function createState(key, initialPageSize = 10) {
    let pageSize = PAGE_SIZES.includes(Number(initialPageSize))
      ? Number(initialPageSize)
      : PAGE_SIZES[0];
    return {
      key: String(key || `table`),
      page: 1,
      pageSize,
    };
  }

  function reset(state) {
    state.page = 1;
    return state;
  }

  function paginate(rows, state) {
    let collection = Array.isArray(rows) ? rows : [],
      totalRows = collection.length,
      pageSize = PAGE_SIZES.includes(Number(state.pageSize))
        ? Number(state.pageSize)
        : PAGE_SIZES[0],
      totalPages = Math.max(1, Math.ceil(totalRows / pageSize)),
      page = Math.max(1, Math.min(Number(state.page) || 1, totalPages)),
      start = totalRows ? (page - 1) * pageSize : 0,
      end = totalRows ? Math.min(start + pageSize, totalRows) : 0;
    state.page = page;
    state.pageSize = pageSize;
    return {
      page,
      pageSize,
      totalRows,
      totalPages,
      start,
      end,
      firstRow: totalRows ? start + 1 : 0,
      lastRow: end,
      rows: collection.slice(start, end),
    };
  }

  function pageWindow(page, totalPages, visible = 5) {
    let count = Math.max(1, Math.min(visible, totalPages)),
      half = Math.floor(count / 2),
      start = Math.max(1, page - half),
      end = Math.min(totalPages, start + count - 1);
    start = Math.max(1, end - count + 1);
    return Array.from({ length: end - start + 1 }, (_, index) => start + index);
  }

  function navIcon(direction, double = !1) {
    let icon = `<span class="pagination-chevron ${direction === `left` ? `pagination-chevron-left` : ``}">${Ob(`chevron-right`)}</span>`;
    return double
      ? `<span class="pagination-double-icon">${icon}${icon}</span>`
      : icon;
  }

  function render(result, options = {}) {
    let label = options.label || `records`,
      pages = pageWindow(result.page, result.totalPages),
      disableFirst = result.page <= 1,
      disableLast = result.page >= result.totalPages,
      pageButtons = pages
        .map(
          (page) =>
            `<button class="pagination-page${page === result.page ? ` is-active` : ``}" type="button" data-pagination-page="${page}" aria-label="Go to page ${page}" ${page === result.page ? `aria-current="page"` : ``}>${page}</button>`,
        )
        .join(``);
    return `<div class="pagination-summary"><span>Showing <strong>${result.firstRow}–${result.lastRow}</strong> of <strong>${result.totalRows}</strong> ${$(label)}</span><label class="pagination-size"><span>Rows per page</span><select data-pagination-size aria-label="Rows per page">${PAGE_SIZES.map((size) => `<option value="${size}" ${size === result.pageSize ? `selected` : ``}>${size}</option>`).join(``)}</select></label></div><nav class="pagination-controls" aria-label="Table pagination"><button class="pagination-nav" type="button" data-pagination-action="first" aria-label="First page" title="First page" ${disableFirst ? `disabled` : ``}>${navIcon(`left`, !0)}</button><button class="pagination-nav pagination-nav-wide" type="button" data-pagination-action="previous" aria-label="Previous page" ${
      disableFirst
        ? `disabled
      `
        : ``
    }>${navIcon(`left`)}<span>Previous</span></button><div class="pagination-pages" aria-label="Page numbers">${pageButtons}</div><button class="pagination-nav pagination-nav-wide" type="button" data-pagination-action="next" aria-label="Next page" ${disableLast ? `disabled` : ``}><span>Next</span>${navIcon(`right`)}</button><button class="pagination-nav" type="button" data-pagination-action="last" aria-label="Last page" title="Last page" ${disableLast ? `disabled` : ``}>${navIcon(`right`, !0)}</button><span class="pagination-page-status" aria-live="polite">Page ${result.page} of ${result.totalPages}</span></nav>`;
  }

  function bind(root, state, rerender) {
    if (!root) return;
    if (typeof rerender !== `function`) {
      console.error(`Pagination mount requires a re-render function.`, {
        table: state?.key || `unknown`,
        received: rerender,
      });
      return;
    }
    root
      .querySelector(`[data-pagination-size]`)
      ?.addEventListener(`change`, (event) => {
        let requestedSize = Number(event.target.value);
        state.pageSize = PAGE_SIZES.includes(requestedSize)
          ? requestedSize
          : PAGE_SIZES[0];
        state.page = 1;
        rerender();
      });
    root.querySelectorAll(`[data-pagination-page]`).forEach((button) =>
      button.addEventListener(`click`, () => {
        state.page = Number(button.dataset.paginationPage) || 1;
        rerender();
      }),
    );
    root.querySelectorAll(`[data-pagination-action]`).forEach((button) =>
      button.addEventListener(`click`, () => {
        if (button.disabled) return;
        let action = button.dataset.paginationAction;
        if (action === `first`) state.page = 1;
        if (action === `previous`) state.page -= 1;
        if (action === `next`) state.page += 1;
        if (action === `last`)
          state.page =
            Number(button.closest(`.table-footer`)?.dataset.totalPages) ||
            state.page;
        rerender();
      }),
    );
    if (typeof Db === `function`) Db(root);
  }

  function mount(footer, result, state, rerender, options = {}) {
    if (!footer) return;
    footer.dataset.totalPages = String(result.totalPages);
    footer.innerHTML = render(result, options);
    bind(footer, state, rerender);
  }

  return {
    PAGE_SIZES,
    createState,
    reset,
    paginate,
    render,
    bind,
    mount,
  };
})();
