(() => {
  'use strict';

  const KEYS = {
    products: 'WOONIVERSE_TOOLS_POS_PRODUCTS_V1',
    sales: 'WOONIVERSE_TOOLS_POS_SALES_V1',
    cash: 'WOONIVERSE_TOOLS_POS_CASH_SHIFTS_V1',
  };

  const PAYMENT_LABELS = {
    card: '카드',
    cash: '현금',
    transfer: '계좌이체',
    simplepay: '간편결제',
    other: '기타',
  };

  const fmt = new Intl.NumberFormat('ko-KR');
  const cart = new Map();
  let products = [];
  let sales = [];
  let cashShifts = {};
  let html5Scanner = null;
  let scanLock = false;
  let cartRenderToken = 0;

  const $ = (id) => document.getElementById(id);

  const els = {
    storageStatus: $('storageStatus'),
    backupBtn: $('backupBtn'),
    toast: $('toast'),
    barcodeInput: $('barcodeInput'),
    addBarcodeBtn: $('addBarcodeBtn'),
    scanMessage: $('scanMessage'),
    quickSearch: $('quickSearch'),
    quickProductGrid: $('quickProductGrid'),
    cartBody: $('cartBody'),
    cartCount: $('cartCount'),
    summaryQty: $('summaryQty'),
    totalAmount: $('totalAmount'),
    paymentMethod: $('paymentMethod'),
    cashReceiveBox: $('cashReceiveBox'),
    cashReceived: $('cashReceived'),
    cashChange: $('cashChange'),
    saleMemo: $('saleMemo'),
    clearCartBtn: $('clearCartBtn'),
    checkoutBtn: $('checkoutBtn'),
    checkoutResult: $('checkoutResult'),
    cameraStartBtn: $('cameraStartBtn'),
    cameraStopBtn: $('cameraStopBtn'),
    cameraReader: $('cameraReader'),
    cameraStatus: $('cameraStatus'),
    productForm: $('productForm'),
    productFormTitle: $('productFormTitle'),
    productId: $('productId'),
    productBarcode: $('productBarcode'),
    productName: $('productName'),
    productPrice: $('productPrice'),
    productStock: $('productStock'),
    productActive: $('productActive'),
    productResetBtn: $('productResetBtn'),
    productSearch: $('productSearch'),
    productListBody: $('productListBody'),
    salesFrom: $('salesFrom'),
    salesTo: $('salesTo'),
    salesMethod: $('salesMethod'),
    salesStatus: $('salesStatus'),
    salesCsvBtn: $('salesCsvBtn'),
    salesSummary: $('salesSummary'),
    salesListBody: $('salesListBody'),
    cashDate: $('cashDate'),
    startCash: $('startCash'),
    cashIn: $('cashIn'),
    cashOut: $('cashOut'),
    closingCash: $('closingCash'),
    cashNote: $('cashNote'),
    saveCashShiftBtn: $('saveCashShiftBtn'),
    cashSummary: $('cashSummary'),
    productCsvInput: $('productCsvInput'),
    importProductsBtn: $('importProductsBtn'),
    exportProductsBtn: $('exportProductsBtn'),
    importResult: $('importResult'),
    backupFile: $('backupFile'),
    restoreBtn: $('restoreBtn'),
    resetAllBtn: $('resetAllBtn'),
  };

  function money(value) {
    return `${fmt.format(Number(value || 0))}원`;
  }

  function number(value) {
    const n = Number(String(value ?? '').replace(/,/g, ''));
    return Number.isFinite(n) ? n : 0;
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>'"]/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#039;', '"': '&quot;',
    }[char]));
  }

  function today() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function isoNow() {
    return new Date().toISOString();
  }

  function localDateTime(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    const ss = String(d.getSeconds()).padStart(2, '0');
    return `${y}-${m}-${day} ${hh}:${mm}:${ss}`;
  }

  function datePart(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function saleNo() {
    const d = new Date();
    const parts = [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, '0'),
      String(d.getDate()).padStart(2, '0'),
      String(d.getHours()).padStart(2, '0'),
      String(d.getMinutes()).padStart(2, '0'),
      String(d.getSeconds()).padStart(2, '0'),
    ];
    return `WV-${parts.slice(0, 3).join('')}-${parts.slice(3).join('')}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
  }

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed ?? fallback;
    } catch (err) {
      console.warn('localStorage parse failed', key, err);
      return fallback;
    }
  }

  function saveJson(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function saveAll() {
    saveJson(KEYS.products, products);
    saveJson(KEYS.sales, sales);
    saveJson(KEYS.cash, cashShifts);
  }

  function seedProductsIfEmpty() {
    if (products.length > 0) return;
    products = [
      {
        id: uid('prd'),
        barcode: '880000000001',
        name: '샘플 상품 A',
        price: 15000,
        stockQty: 100,
        active: true,
        createdAt: isoNow(),
        updatedAt: isoNow(),
      },
      {
        id: uid('prd'),
        barcode: '880000000002',
        name: '샘플 상품 B',
        price: 13000,
        stockQty: 50,
        active: true,
        createdAt: isoNow(),
        updatedAt: isoNow(),
      },
    ];
    saveJson(KEYS.products, products);
  }

  function toast(message) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.classList.remove('hidden');
    window.clearTimeout(els.toast._timer);
    els.toast._timer = window.setTimeout(() => els.toast.classList.add('hidden'), 1500);
  }

  function setHint(el, message, type = '') {
    if (!el) return;
    el.textContent = message;
    el.className = `hint ${type}`.trim();
  }

  function showResult(el, message, type = 'success') {
    if (!el) return;
    el.className = `result ${type}`;
    el.innerHTML = message;
  }

  function hideResult(el) {
    if (!el) return;
    el.className = 'result hidden';
    el.innerHTML = '';
  }

  function getProductByBarcode(barcode) {
    const code = String(barcode || '').trim();
    return products.find((p) => p.barcode === code) || null;
  }

  function getProductById(id) {
    return products.find((p) => p.id === id) || null;
  }

  function activeProducts(query = '') {
    const q = String(query || '').trim().toLowerCase();
    return products
      .filter((p) => p.active)
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.barcode.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  }

  function cartTotal() {
    let total = 0;
    let qty = 0;
    cart.forEach((item) => {
      total += item.price * item.qty;
      qty += item.qty;
    });
    return { total, qty };
  }

  function focusBarcodeInput() {
    if (!els.barcodeInput) return;
    try { els.barcodeInput.focus({ preventScroll: true }); }
    catch (err) { els.barcodeInput.focus(); }
  }

  function addProductToCart(product, qty = 1) {
    if (!product || !product.barcode) return;
    if (!product.active) {
      setHint(els.scanMessage, '비활성 상품은 판매할 수 없습니다.', 'error');
      return;
    }

    const existing = cart.get(product.barcode);
    const currentQty = existing ? existing.qty : 0;
    const nextQty = currentQty + qty;

    if (product.stockQty !== null && product.stockQty !== undefined && Number(product.stockQty) < nextQty) {
      setHint(els.scanMessage, `재고 부족: 현재 ${product.stockQty}개`, 'error');
      return;
    }

    if (existing) {
      existing.qty = nextQty;
    } else {
      cart.set(product.barcode, {
        barcode: product.barcode,
        name: product.name,
        price: Number(product.price || 0),
        qty: Number(qty || 1),
      });
    }

    renderCart();
    setHint(els.scanMessage, `${product.name} 추가됨`, 'ok');
    toast(`${product.name} 추가`);
  }

  function lookupAndAddBarcode(rawBarcode) {
    const barcode = String(rawBarcode || '').trim();
    if (!barcode) return;

    const product = getProductByBarcode(barcode);
    if (!product) {
      setHint(els.scanMessage, `미등록 바코드: ${barcode}`, 'error');
      if (els.barcodeInput) els.barcodeInput.select();
      return;
    }

    addProductToCart(product, 1);
    if (els.barcodeInput) els.barcodeInput.value = '';
    focusBarcodeInput();
  }

  function renderQuickProducts() {
    if (!els.quickProductGrid) return;
    const list = activeProducts(els.quickSearch ? els.quickSearch.value : '');

    if (list.length === 0) {
      els.quickProductGrid.innerHTML = '<div class="empty">판매 활성화된 상품이 없습니다.</div>';
      return;
    }

    els.quickProductGrid.innerHTML = list.map((p) => {
      const soldout = p.stockQty !== null && p.stockQty !== undefined && Number(p.stockQty) <= 0;
      return `
        <button type="button" class="quick-product-btn ${soldout ? 'soldout' : ''}" data-barcode="${escapeHtml(p.barcode)}" ${soldout ? 'disabled' : ''}>
          <strong>${escapeHtml(p.name)}</strong>
          <span>${money(p.price)}</span>
          <small>${soldout ? '품절' : `${escapeHtml(p.barcode)} · 재고 ${p.stockQty === null || p.stockQty === undefined ? '무제한' : fmt.format(p.stockQty)}`}</small>
        </button>
      `;
    }).join('');
  }

  function renderCart() {
    if (!els.cartBody) return;
    const token = ++cartRenderToken;
    const { total, qty } = cartTotal();

    if (cart.size === 0) {
      els.cartBody.innerHTML = '<tr><td colspan="5" class="empty">장바구니가 비어 있습니다.</td></tr>';
    } else {
      els.cartBody.innerHTML = Array.from(cart.values()).map((item) => `
        <tr>
          <td><strong>${escapeHtml(item.name)}</strong><br><small>${escapeHtml(item.barcode)}</small></td>
          <td class="num">${money(item.price)}</td>
          <td>
            <div class="qty-control">
              <button type="button" data-cart-act="minus" data-barcode="${escapeHtml(item.barcode)}">-</button>
              <input type="number" min="1" value="${item.qty}" data-cart-act="qty" data-barcode="${escapeHtml(item.barcode)}" aria-label="수량">
              <button type="button" data-cart-act="plus" data-barcode="${escapeHtml(item.barcode)}">+</button>
            </div>
          </td>
          <td class="num">${money(item.price * item.qty)}</td>
          <td><button type="button" class="btn small danger" data-cart-act="remove" data-barcode="${escapeHtml(item.barcode)}">제외</button></td>
        </tr>
      `).join('');
    }

    if (els.totalAmount) els.totalAmount.textContent = money(total);
    if (els.cartCount) els.cartCount.textContent = `${qty}개`;
    if (els.summaryQty) els.summaryQty.textContent = `${qty}개`;
    updateCashChange();

    // 모바일 스캐너 입력 포커스가 렌더링 직후 흔들리는 경우를 막기 위한 아주 작은 지연.
    window.setTimeout(() => {
      if (token === cartRenderToken) {}
    }, 0);
  }

  function updateCashChange() {
    const { total } = cartTotal();
    const received = number(els.cashReceived ? els.cashReceived.value : 0);
    const effectiveReceived = received || total;
    const change = Math.max(0, effectiveReceived - total);
    if (els.cashChange) els.cashChange.textContent = money(change);
  }

  function toggleCashReceiveBox() {
    const isCash = els.paymentMethod && els.paymentMethod.value === 'cash';
    if (els.cashReceiveBox) els.cashReceiveBox.classList.toggle('hidden', !isCash);
    updateCashChange();
  }

  function validateStockBeforeCheckout() {
    for (const item of cart.values()) {
      const product = getProductByBarcode(item.barcode);
      if (!product) return `상품이 삭제되었습니다: ${item.name}`;
      if (product.stockQty !== null && product.stockQty !== undefined && Number(product.stockQty) < item.qty) {
        return `재고 부족: ${product.name} / 현재 ${product.stockQty}개 / 장바구니 ${item.qty}개`;
      }
    }
    return '';
  }

  function decreaseStock(items) {
    items.forEach((item) => {
      const p = getProductByBarcode(item.barcode);
      if (p && p.stockQty !== null && p.stockQty !== undefined) {
        p.stockQty = Math.max(0, Number(p.stockQty) - Number(item.qty));
        p.updatedAt = isoNow();
      }
    });
  }

  function restoreStock(items) {
    items.forEach((item) => {
      const p = getProductByBarcode(item.barcode);
      if (p && p.stockQty !== null && p.stockQty !== undefined) {
        p.stockQty = Number(p.stockQty) + Number(item.qty);
        p.updatedAt = isoNow();
      }
    });
  }

  function checkout() {
    hideResult(els.checkoutResult);

    if (cart.size === 0) {
      setHint(els.scanMessage, '결제할 상품이 없습니다.', 'error');
      focusBarcodeInput();
      return;
    }

    const stockError = validateStockBeforeCheckout();
    if (stockError) {
      showResult(els.checkoutResult, escapeHtml(stockError), 'error');
      return;
    }

    const { total, qty } = cartTotal();
    const paymentMethod = els.paymentMethod ? els.paymentMethod.value : 'card';
    const receivedCash = paymentMethod === 'cash' ? (number(els.cashReceived.value) || total) : 0;

    if (paymentMethod === 'cash' && receivedCash < total) {
      showResult(els.checkoutResult, '받은 현금이 총 결제금액보다 적습니다.', 'error');
      return;
    }

    const ok = window.confirm(`${PAYMENT_LABELS[paymentMethod]} 결제로 저장할까요?\n총 금액: ${money(total)}\n수량: ${qty}개`);
    if (!ok) return;

    const items = Array.from(cart.values()).map((item) => ({
      barcode: item.barcode,
      name: item.name,
      unitPrice: Number(item.price),
      qty: Number(item.qty),
      lineTotal: Number(item.price) * Number(item.qty),
    }));

    const sale = {
      id: uid('sale'),
      saleNo: saleNo(),
      createdAt: isoNow(),
      paymentMethod,
      paymentLabel: PAYMENT_LABELS[paymentMethod] || paymentMethod,
      items,
      itemQty: qty,
      totalAmount: total,
      memo: els.saleMemo ? els.saleMemo.value.trim() : '',
      status: 'normal',
      refundedAt: null,
      refundReason: '',
      receivedCash,
      changeCash: paymentMethod === 'cash' ? Math.max(0, receivedCash - total) : 0,
    };

    decreaseStock(items);
    sales.unshift(sale);
    saveAll();

    cart.clear();
    renderCart();
    renderQuickProducts();
    renderProductList();
    renderSales();
    renderCashShift();
    if (els.saleMemo) els.saleMemo.value = '';
    if (els.cashReceived) els.cashReceived.value = '';
    showResult(els.checkoutResult, `<strong>결제 저장 완료</strong><br>결제번호: ${escapeHtml(sale.saleNo)}<br>결제수단: ${escapeHtml(sale.paymentLabel)}<br>금액: ${money(total)}`, 'success');
    setHint(els.scanMessage, '결제가 저장되었습니다.', 'ok');
    focusBarcodeInput();
  }

  function resetProductForm() {
    if (!els.productForm) return;
    els.productForm.reset();
    els.productId.value = '';
    els.productActive.checked = true;
    els.productFormTitle.textContent = '상품 등록';
    els.productBarcode.focus();
  }

  function saveProductFromForm(e) {
    e.preventDefault();
    const id = els.productId.value;
    const barcode = els.productBarcode.value.trim();
    const name = els.productName.value.trim();
    const price = number(els.productPrice.value);
    const stockRaw = els.productStock.value.trim();
    const stockQty = stockRaw === '' ? null : number(stockRaw);
    const active = Boolean(els.productActive.checked);

    if (!barcode || !name || price < 0) {
      toast('바코드, 상품명, 금액을 확인하세요.');
      return;
    }

    const duplicate = products.find((p) => p.barcode === barcode && p.id !== id);
    if (duplicate) {
      toast('이미 등록된 바코드입니다.');
      return;
    }

    if (id) {
      const p = getProductById(id);
      if (!p) return;
      Object.assign(p, { barcode, name, price, stockQty, active, updatedAt: isoNow() });
      toast('상품 수정 완료');
    } else {
      products.unshift({ id: uid('prd'), barcode, name, price, stockQty, active, createdAt: isoNow(), updatedAt: isoNow() });
      toast('상품 등록 완료');
    }

    saveJson(KEYS.products, products);
    resetProductForm();
    renderAll();
  }

  function renderProductList() {
    if (!els.productListBody) return;
    const q = els.productSearch ? els.productSearch.value.trim().toLowerCase() : '';
    const list = products
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.barcode.toLowerCase().includes(q))
      .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));

    if (list.length === 0) {
      els.productListBody.innerHTML = '<tr><td colspan="6" class="empty">상품이 없습니다.</td></tr>';
      return;
    }

    els.productListBody.innerHTML = list.map((p) => `
      <tr>
        <td>${p.active ? '<span class="state on">활성</span>' : '<span class="state off">비활성</span>'}</td>
        <td>${escapeHtml(p.barcode)}</td>
        <td>${escapeHtml(p.name)}</td>
        <td class="num">${money(p.price)}</td>
        <td>${p.stockQty === null || p.stockQty === undefined ? '무제한' : fmt.format(p.stockQty)}</td>
        <td class="actions">
          <button type="button" class="btn small" data-product-act="edit" data-id="${escapeHtml(p.id)}">수정</button>
          <button type="button" class="btn small" data-product-act="toggle" data-id="${escapeHtml(p.id)}">${p.active ? '비활성' : '활성'}</button>
          <button type="button" class="btn small danger" data-product-act="delete" data-id="${escapeHtml(p.id)}">삭제</button>
        </td>
      </tr>
    `).join('');
  }

  function handleProductAction(e) {
    const btn = e.target.closest('[data-product-act]');
    if (!btn) return;
    const id = btn.dataset.id;
    const p = getProductById(id);
    if (!p) return;
    const act = btn.dataset.productAct;

    if (act === 'edit') {
      els.productId.value = p.id;
      els.productBarcode.value = p.barcode;
      els.productName.value = p.name;
      els.productPrice.value = p.price;
      els.productStock.value = p.stockQty === null || p.stockQty === undefined ? '' : p.stockQty;
      els.productActive.checked = Boolean(p.active);
      els.productFormTitle.textContent = '상품 수정';
      document.querySelector('[data-tab="products"]').click();
      els.productBarcode.focus();
      return;
    }

    if (act === 'toggle') {
      p.active = !p.active;
      p.updatedAt = isoNow();
      saveJson(KEYS.products, products);
      renderAll();
      return;
    }

    if (act === 'delete') {
      const used = sales.some((s) => s.items.some((item) => item.barcode === p.barcode));
      const msg = used
        ? '이미 결제내역에 사용된 상품입니다. 삭제해도 기존 판매 내역에는 상품명이 남습니다. 삭제할까요?'
        : '상품을 삭제할까요?';
      if (!window.confirm(msg)) return;
      products = products.filter((item) => item.id !== id);
      saveJson(KEYS.products, products);
      renderAll();
    }
  }

  function currentSalesFilters() {
    const from = els.salesFrom ? els.salesFrom.value : today();
    const to = els.salesTo ? els.salesTo.value : today();
    const method = els.salesMethod ? els.salesMethod.value : 'all';
    const status = els.salesStatus ? els.salesStatus.value : 'all';
    return { from, to, method, status };
  }

  function filterSales() {
    const { from, to, method, status } = currentSalesFilters();
    return sales.filter((s) => {
      const d = datePart(s.createdAt);
      if (from && d < from) return false;
      if (to && d > to) return false;
      if (method !== 'all' && s.paymentMethod !== method) return false;
      if (status !== 'all' && s.status !== status) return false;
      return true;
    });
  }

  function renderSalesSummary(list) {
    if (!els.salesSummary) return;
    const normal = list.filter((s) => s.status === 'normal');
    const refunded = list.filter((s) => s.status === 'refunded');
    const normalTotal = normal.reduce((sum, s) => sum + Number(s.totalAmount || 0), 0);
    const refundedTotal = refunded.reduce((sum, s) => sum + Number(s.totalAmount || 0), 0);
    const qty = normal.reduce((sum, s) => sum + Number(s.itemQty || 0), 0);

    const byMethod = normal.reduce((acc, s) => {
      acc[s.paymentMethod] = (acc[s.paymentMethod] || 0) + Number(s.totalAmount || 0);
      return acc;
    }, {});

    els.salesSummary.innerHTML = `
      <div><span>정상 결제</span><strong>${fmt.format(normal.length)}건</strong></div>
      <div><span>정상 수량</span><strong>${fmt.format(qty)}개</strong></div>
      <div><span>정상 금액</span><strong>${money(normalTotal)}</strong></div>
      <div><span>반품 금액</span><strong>${money(refundedTotal)}</strong></div>
      <div><span>카드 / 현금 / 계좌</span><strong>${money(byMethod.card || 0)} / ${money(byMethod.cash || 0)} / ${money(byMethod.transfer || 0)}</strong></div>
    `;
  }

  function saleDetailHtml(sale) {
    const items = sale.items.map((item) => `<li>${escapeHtml(item.name)} · ${fmt.format(item.qty)}개 · ${money(item.lineTotal)}</li>`).join('');
    const cashLine = sale.paymentMethod === 'cash'
      ? `<p>받은 현금: ${money(sale.receivedCash)} / 거스름돈: ${money(sale.changeCash)}</p>`
      : '';
    const refundLine = sale.status === 'refunded'
      ? `<p>반품일시: ${escapeHtml(localDateTime(sale.refundedAt))} / 사유: ${escapeHtml(sale.refundReason || '-')}</p>`
      : '';
    return `
      <tr class="detail-row" data-detail-for="${escapeHtml(sale.id)}">
        <td colspan="8">
          <ul class="item-detail-list">${items}</ul>
          ${cashLine}
          ${refundLine}
        </td>
      </tr>
    `;
  }

  function renderSales() {
    if (!els.salesListBody) return;
    const list = filterSales();
    renderSalesSummary(list);

    if (list.length === 0) {
      els.salesListBody.innerHTML = '<tr><td colspan="8" class="empty">결제내역이 없습니다.</td></tr>';
      return;
    }

    els.salesListBody.innerHTML = list.map((s) => `
      <tr class="${s.status === 'refunded' ? 'returned-row' : ''}">
        <td>${s.status === 'normal' ? '<span class="state on">정상</span>' : '<span class="state off">반품</span>'}</td>
        <td>${escapeHtml(s.saleNo)}</td>
        <td>${escapeHtml(localDateTime(s.createdAt))}</td>
        <td>${escapeHtml(PAYMENT_LABELS[s.paymentMethod] || s.paymentMethod)}</td>
        <td class="num">${fmt.format(s.itemQty || 0)}개</td>
        <td class="num">${money(s.totalAmount)}</td>
        <td>${escapeHtml(s.memo || '')}</td>
        <td class="actions">
          <button type="button" class="btn small" data-sale-act="detail" data-id="${escapeHtml(s.id)}">품목</button>
          ${s.status === 'normal' ? `<button type="button" class="btn small danger" data-sale-act="refund" data-id="${escapeHtml(s.id)}">반품</button>` : ''}
        </td>
      </tr>
    `).join('');
  }

  function handleSaleAction(e) {
    const btn = e.target.closest('[data-sale-act]');
    if (!btn) return;
    const sale = sales.find((s) => s.id === btn.dataset.id);
    if (!sale) return;

    if (btn.dataset.saleAct === 'detail') {
      const existing = document.querySelector(`[data-detail-for="${sale.id}"]`);
      if (existing) {
        existing.remove();
        return;
      }
      const row = btn.closest('tr');
      row.insertAdjacentHTML('afterend', saleDetailHtml(sale));
      return;
    }

    if (btn.dataset.saleAct === 'refund') {
      const reason = window.prompt('반품/환불 사유를 입력하세요.', '고객 요청');
      if (reason === null) return;
      const ok = window.confirm('이 결제건을 반품 처리할까요? 재고가 복구되고 정산에서 반품으로 표시됩니다.');
      if (!ok) return;

      sale.status = 'refunded';
      sale.refundedAt = isoNow();
      sale.refundReason = reason.trim();
      restoreStock(sale.items);
      saveAll();
      renderAll();
      toast('반품 처리 완료');
    }
  }

  function getCashShift(date) {
    return cashShifts[date] || {
      date,
      startCash: 0,
      cashIn: 0,
      cashOut: 0,
      closingCash: 0,
      note: '',
      updatedAt: null,
    };
  }

  function getCashStats(date) {
    const grossCashSales = sales
      .filter((s) => datePart(s.createdAt) === date && s.paymentMethod === 'cash')
      .reduce((sum, s) => sum + Number(s.totalAmount || 0), 0);

    const cashRefunds = sales
      .filter((s) => s.status === 'refunded' && s.paymentMethod === 'cash' && datePart(s.refundedAt) === date)
      .reduce((sum, s) => sum + Number(s.totalAmount || 0), 0);

    const normalCashSales = sales
      .filter((s) => datePart(s.createdAt) === date && s.paymentMethod === 'cash' && s.status === 'normal')
      .reduce((sum, s) => sum + Number(s.totalAmount || 0), 0);

    const methodTotals = Object.keys(PAYMENT_LABELS).reduce((acc, key) => {
      acc[key] = sales
        .filter((s) => datePart(s.createdAt) === date && s.paymentMethod === key && s.status === 'normal')
        .reduce((sum, s) => sum + Number(s.totalAmount || 0), 0);
      return acc;
    }, {});

    return { grossCashSales, cashRefunds, normalCashSales, methodTotals };
  }

  function loadCashShiftForm() {
    if (!els.cashDate) return;
    const date = els.cashDate.value || today();
    const shift = getCashShift(date);
    els.startCash.value = shift.startCash || '';
    els.cashIn.value = shift.cashIn || '';
    els.cashOut.value = shift.cashOut || '';
    els.closingCash.value = shift.closingCash || '';
    els.cashNote.value = shift.note || '';
  }

  function saveCashShift() {
    const date = els.cashDate.value || today();
    cashShifts[date] = {
      date,
      startCash: number(els.startCash.value),
      cashIn: number(els.cashIn.value),
      cashOut: number(els.cashOut.value),
      closingCash: number(els.closingCash.value),
      note: els.cashNote.value.trim(),
      updatedAt: isoNow(),
    };
    saveJson(KEYS.cash, cashShifts);
    renderCashShift();
    toast('시재 저장 완료');
  }

  function renderCashShift() {
    if (!els.cashSummary || !els.cashDate) return;
    const date = els.cashDate.value || today();
    const shift = getCashShift(date);
    const stats = getCashStats(date);
    const expected = Number(shift.startCash || 0) + stats.grossCashSales - stats.cashRefunds + Number(shift.cashIn || 0) - Number(shift.cashOut || 0);
    const diff = Number(shift.closingCash || 0) - expected;
    const diffClass = diff > 0 ? 'plus' : diff < 0 ? 'minus' : 'zero';

    els.cashSummary.innerHTML = `
      <div class="cash-card"><span>시작시재</span><strong>${money(shift.startCash)}</strong></div>
      <div class="cash-card"><span>현금 판매 총액</span><strong>${money(stats.grossCashSales)}</strong></div>
      <div class="cash-card"><span>현금 환불</span><strong>${money(stats.cashRefunds)}</strong></div>
      <div class="cash-card"><span>입금 / 출금</span><strong>${money(shift.cashIn)} / ${money(shift.cashOut)}</strong></div>
      <div class="cash-card"><span>예상 마감시재</span><strong>${money(expected)}</strong></div>
      <div class="cash-card"><span>실제 마감시재</span><strong>${money(shift.closingCash)}</strong></div>
      <div class="cash-card diff ${diffClass}"><span>차액</span><strong>${diff > 0 ? '+' : ''}${money(diff)}</strong></div>
      <div class="cash-card"><span>정상 현금 매출</span><strong>${money(stats.normalCashSales)}</strong></div>
      <div class="cash-card wide">
        <span>결제수단별 정상 매출</span>
        <p class="cash-formula">카드 ${money(stats.methodTotals.card)} · 현금 ${money(stats.methodTotals.cash)} · 계좌이체 ${money(stats.methodTotals.transfer)} · 간편결제 ${money(stats.methodTotals.simplepay)} · 기타 ${money(stats.methodTotals.other)}</p>
        <p class="cash-formula">계산식: ${money(shift.startCash)} + ${money(stats.grossCashSales)} - ${money(stats.cashRefunds)} + ${money(shift.cashIn)} - ${money(shift.cashOut)} = ${money(expected)}</p>
        <p class="cash-formula">메모: ${escapeHtml(shift.note || '-')}</p>
      </div>
    `;
  }

  function downloadFile(filename, content, type = 'text/plain;charset=utf-8') {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function csvEscape(value) {
    const text = String(value ?? '');
    if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
    return text;
  }

  function makeCsv(rows) {
    return '\ufeff' + rows.map((row) => row.map(csvEscape).join(',')).join('\n');
  }

  function exportProductsCsv() {
    const rows = [
      ['barcode', 'name', 'price', 'stock_qty', 'is_active'],
      ...products.map((p) => [p.barcode, p.name, p.price, p.stockQty ?? '', p.active ? 1 : 0]),
    ];
    downloadFile(`wooniverse-pos-products-${today()}.csv`, makeCsv(rows), 'text/csv;charset=utf-8');
  }

  function exportSalesCsv() {
    const list = filterSales();
    const rows = [
      ['status', 'sale_no', 'created_at', 'payment_method', 'item_qty', 'total_amount', 'memo', 'items', 'refunded_at', 'refund_reason'],
      ...list.map((s) => [
        s.status,
        s.saleNo,
        localDateTime(s.createdAt),
        PAYMENT_LABELS[s.paymentMethod] || s.paymentMethod,
        s.itemQty,
        s.totalAmount,
        s.memo || '',
        s.items.map((item) => `${item.name} x ${item.qty}`).join(' / '),
        s.refundedAt ? localDateTime(s.refundedAt) : '',
        s.refundReason || '',
      ]),
    ];
    downloadFile(`wooniverse-pos-sales-${today()}.csv`, makeCsv(rows), 'text/csv;charset=utf-8');
  }

  function exportBackup() {
    const data = {
      app: 'WOONIVERSE_TOOLS_LOCAL_POS',
      version: 1,
      exportedAt: isoNow(),
      products,
      sales,
      cashShifts,
    };
    downloadFile(`wooniverse-pos-backup-${today()}.json`, JSON.stringify(data, null, 2), 'application/json;charset=utf-8');
  }

  function parseCsv(text) {
    const rows = [];
    let row = [];
    let cell = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i += 1) {
      const char = text[i];
      const next = text[i + 1];

      if (char === '"') {
        if (inQuotes && next === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
        continue;
      }

      if (char === ',' && !inQuotes) {
        row.push(cell.trim());
        cell = '';
        continue;
      }

      if ((char === '\n' || char === '\r') && !inQuotes) {
        if (char === '\r' && next === '\n') i += 1;
        row.push(cell.trim());
        if (row.some((v) => v !== '')) rows.push(row);
        row = [];
        cell = '';
        continue;
      }

      cell += char;
    }

    row.push(cell.trim());
    if (row.some((v) => v !== '')) rows.push(row);
    return rows;
  }

  function importProductsCsv() {
    hideResult(els.importResult);
    const text = els.productCsvInput ? els.productCsvInput.value.trim() : '';
    if (!text) {
      showResult(els.importResult, 'CSV 내용을 입력하세요.', 'error');
      return;
    }

    const rows = parseCsv(text);
    if (rows.length === 0) {
      showResult(els.importResult, '읽을 수 있는 행이 없습니다.', 'error');
      return;
    }

    const header = rows[0].map((v) => v.toLowerCase());
    const hasHeader = header.includes('barcode') && header.includes('name');
    const dataRows = hasHeader ? rows.slice(1) : rows;
    const idx = (name, fallback) => hasHeader ? header.indexOf(name) : fallback;

    let added = 0;
    let updated = 0;
    let skipped = 0;

    dataRows.forEach((row) => {
      const barcode = String(row[idx('barcode', 0)] || '').trim();
      const name = String(row[idx('name', 1)] || '').trim();
      const price = number(row[idx('price', 2)]);
      const stockRaw = row[idx('stock_qty', 3)] ?? '';
      const activeRaw = row[idx('is_active', 4)] ?? '1';
      const stockQty = String(stockRaw).trim() === '' ? null : number(stockRaw);
      const active = !['0', 'false', 'N', 'n', '비활성'].includes(String(activeRaw).trim());

      if (!barcode || !name || price < 0) {
        skipped += 1;
        return;
      }

      const existing = getProductByBarcode(barcode);
      if (existing) {
        Object.assign(existing, { name, price, stockQty, active, updatedAt: isoNow() });
        updated += 1;
      } else {
        products.unshift({ id: uid('prd'), barcode, name, price, stockQty, active, createdAt: isoNow(), updatedAt: isoNow() });
        added += 1;
      }
    });

    saveJson(KEYS.products, products);
    renderAll();
    showResult(els.importResult, `상품 가져오기 완료<br>신규 ${added}개 / 수정 ${updated}개 / 건너뜀 ${skipped}개`, 'success');
  }

  function restoreBackup() {
    const file = els.backupFile && els.backupFile.files ? els.backupFile.files[0] : null;
    if (!file) {
      toast('복원할 JSON 파일을 선택하세요.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result || '{}'));
        if (!Array.isArray(data.products) || !Array.isArray(data.sales) || typeof data.cashShifts !== 'object') {
          throw new Error('백업 파일 형식이 맞지 않습니다.');
        }
        const ok = window.confirm('현재 브라우저의 POS 데이터를 백업 파일 내용으로 덮어쓸까요?');
        if (!ok) return;
        products = data.products;
        sales = data.sales;
        cashShifts = data.cashShifts || {};
        saveAll();
        renderAll();
        toast('백업 복원 완료');
      } catch (err) {
        toast(err.message || '복원 실패');
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  function resetAllData() {
    const ok = window.confirm('상품, 결제내역, 현금시재를 모두 삭제할까요? 백업 없으면 복구할 수 없습니다.');
    if (!ok) return;
    localStorage.removeItem(KEYS.products);
    localStorage.removeItem(KEYS.sales);
    localStorage.removeItem(KEYS.cash);
    products = [];
    sales = [];
    cashShifts = {};
    seedProductsIfEmpty();
    cart.clear();
    renderAll();
    toast('초기화 완료');
  }

  async function startCameraScanner() {
    if (!els.cameraReader || !els.cameraStartBtn || !els.cameraStopBtn) return;

    if (!window.isSecureContext && location.hostname !== 'localhost') {
      setHint(els.cameraStatus, '카메라는 HTTPS 또는 localhost에서만 사용할 수 있습니다.', 'error');
      return;
    }

    if (!window.Html5Qrcode) {
      setHint(els.cameraStatus, '스캔 라이브러리를 불러오지 못했습니다. 네트워크를 확인하세요.', 'error');
      return;
    }

    els.cameraStartBtn.disabled = true;
    els.cameraStopBtn.disabled = false;
    els.cameraReader.className = 'camera-reader';
    els.cameraReader.innerHTML = '';
    setHint(els.cameraStatus, '카메라 권한 요청 중...');

    try {
      html5Scanner = new window.Html5Qrcode('cameraReader', false);
      const config = {
        fps: 12,
        rememberLastUsedCamera: true,
        aspectRatio: 1.7777778,
        qrbox(viewfinderWidth, viewfinderHeight) {
          const width = Math.min(Math.floor(viewfinderWidth * 0.82), 520);
          const height = Math.min(Math.floor(viewfinderHeight * 0.38), 120);
          return { width: Math.max(140, width), height: Math.max(70, height) };
        },
      };

      if (window.Html5QrcodeSupportedFormats) {
        const f = window.Html5QrcodeSupportedFormats;
        config.formatsToSupport = [f.EAN_13, f.EAN_8, f.CODE_128, f.CODE_39, f.UPC_A, f.UPC_E, f.ITF, f.QR_CODE].filter(Boolean);
      }

      await html5Scanner.start(
        { facingMode: 'environment' },
        config,
        (decodedText) => {
          if (scanLock) return;
          scanLock = true;
          lookupAndAddBarcode(decodedText);
          setHint(els.cameraStatus, `인식됨: ${decodedText}`, 'ok');
          window.setTimeout(() => { scanLock = false; }, 1300);
        },
        () => {}
      );

      setHint(els.cameraStatus, '카메라 스캔 중입니다.', 'ok');
      window.setTimeout(() => {
        els.cameraReader.querySelectorAll('video, canvas, img').forEach((node) => {
          node.style.width = '100%';
          node.style.height = '100%';
          node.style.objectFit = 'cover';
          node.style.transform = 'none';
        });
      }, 250);
    } catch (err) {
      await stopCameraScanner(true);
      setHint(els.cameraStatus, err.message || '카메라를 시작할 수 없습니다.', 'error');
    }
  }

  async function stopCameraScanner(silent = false) {
    try {
      if (html5Scanner) {
        try { await html5Scanner.stop(); } catch (err) {}
        try { html5Scanner.clear(); } catch (err) {}
        html5Scanner = null;
      }
    } finally {
      scanLock = false;
      if (els.cameraStartBtn) els.cameraStartBtn.disabled = false;
      if (els.cameraStopBtn) els.cameraStopBtn.disabled = true;
      if (els.cameraReader) {
        els.cameraReader.className = 'camera-reader camera-placeholder';
        els.cameraReader.innerHTML = '<span>카메라 스캔 대기 중</span><small>스캔 시작 시 이 영역 안에서만 카메라가 표시됩니다.</small>';
      }
      if (!silent) setHint(els.cameraStatus, '카메라 스캔이 중지되었습니다.');
    }
  }

  function switchTab(tab) {
    document.querySelectorAll('.tab-btn').forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === tab));
    document.querySelectorAll('.tab-panel').forEach((panel) => panel.classList.toggle('active', panel.id === `tab-${tab}`));
    if (tab === 'cash') {
      loadCashShiftForm();
      renderCashShift();
    }
    if (tab === 'sales') renderSales();
    if (tab === 'products') renderProductList();
  }

  function renderAll() {
    renderQuickProducts();
    renderCart();
    renderProductList();
    renderSales();
    loadCashShiftForm();
    renderCashShift();
    if (els.storageStatus) els.storageStatus.textContent = `LOCAL · 상품 ${products.length} · 결제 ${sales.length}`;
  }

  function bindEvents() {
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    if (els.addBarcodeBtn) els.addBarcodeBtn.addEventListener('click', () => lookupAndAddBarcode(els.barcodeInput.value));
    if (els.barcodeInput) {
      els.barcodeInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          lookupAndAddBarcode(els.barcodeInput.value);
        }
      });
    }

    if (els.quickSearch) els.quickSearch.addEventListener('input', renderQuickProducts);
    if (els.quickProductGrid) {
      els.quickProductGrid.addEventListener('click', (e) => {
        const btn = e.target.closest('.quick-product-btn');
        if (!btn || btn.disabled) return;
        const p = getProductByBarcode(btn.dataset.barcode);
        addProductToCart(p, 1);
        focusBarcodeInput();
      });
    }

    if (els.cartBody) {
      els.cartBody.addEventListener('click', (e) => {
        const target = e.target.closest('[data-cart-act]');
        if (!target) return;
        const item = cart.get(target.dataset.barcode);
        if (!item) return;
        const act = target.dataset.cartAct;
        const p = getProductByBarcode(item.barcode);

        if (act === 'plus') {
          if (p && p.stockQty !== null && p.stockQty !== undefined && item.qty >= p.stockQty) {
            toast(`재고 부족: ${p.stockQty}개`);
            return;
          }
          item.qty += 1;
        }
        if (act === 'minus') item.qty = Math.max(1, item.qty - 1);
        if (act === 'remove') cart.delete(item.barcode);
        renderCart();
        focusBarcodeInput();
      });

      els.cartBody.addEventListener('change', (e) => {
        const input = e.target.closest('[data-cart-act="qty"]');
        if (!input) return;
        const item = cart.get(input.dataset.barcode);
        if (!item) return;
        const p = getProductByBarcode(item.barcode);
        let nextQty = Math.max(1, parseInt(input.value || '1', 10));
        if (p && p.stockQty !== null && p.stockQty !== undefined) nextQty = Math.min(nextQty, Number(p.stockQty));
        item.qty = nextQty;
        renderCart();
      });
    }

    if (els.paymentMethod) els.paymentMethod.addEventListener('change', toggleCashReceiveBox);
    if (els.cashReceived) els.cashReceived.addEventListener('input', updateCashChange);
    if (els.clearCartBtn) {
      els.clearCartBtn.addEventListener('click', () => {
        cart.clear();
        renderCart();
        setHint(els.scanMessage, '장바구니를 비웠습니다.');
        focusBarcodeInput();
      });
    }
    if (els.checkoutBtn) els.checkoutBtn.addEventListener('click', checkout);

    if (els.cameraStartBtn) els.cameraStartBtn.addEventListener('click', startCameraScanner);
    if (els.cameraStopBtn) els.cameraStopBtn.addEventListener('click', () => stopCameraScanner(false));

    if (els.productForm) els.productForm.addEventListener('submit', saveProductFromForm);
    if (els.productResetBtn) els.productResetBtn.addEventListener('click', resetProductForm);
    if (els.productSearch) els.productSearch.addEventListener('input', renderProductList);
    if (els.productListBody) els.productListBody.addEventListener('click', handleProductAction);

    [els.salesFrom, els.salesTo, els.salesMethod, els.salesStatus].forEach((el) => {
      if (el) el.addEventListener('change', renderSales);
    });
    if (els.salesCsvBtn) els.salesCsvBtn.addEventListener('click', exportSalesCsv);
    if (els.salesListBody) els.salesListBody.addEventListener('click', handleSaleAction);

    if (els.cashDate) {
      els.cashDate.addEventListener('change', () => {
        loadCashShiftForm();
        renderCashShift();
      });
    }
    [els.startCash, els.cashIn, els.cashOut, els.closingCash, els.cashNote].forEach((el) => {
      if (el) el.addEventListener('input', renderCashShift);
    });
    if (els.saveCashShiftBtn) els.saveCashShiftBtn.addEventListener('click', saveCashShift);

    if (els.importProductsBtn) els.importProductsBtn.addEventListener('click', importProductsCsv);
    if (els.exportProductsBtn) els.exportProductsBtn.addEventListener('click', exportProductsCsv);
    if (els.backupBtn) els.backupBtn.addEventListener('click', exportBackup);
    if (els.restoreBtn) els.restoreBtn.addEventListener('click', restoreBackup);
    if (els.resetAllBtn) els.resetAllBtn.addEventListener('click', resetAllData);

    window.addEventListener('beforeunload', () => {
      if (html5Scanner) {
        try { html5Scanner.stop(); } catch (err) {}
      }
    });
  }

  function init() {
    products = loadJson(KEYS.products, []);
    sales = loadJson(KEYS.sales, []);
    cashShifts = loadJson(KEYS.cash, {});
    seedProductsIfEmpty();

    const d = today();
    if (els.salesFrom) els.salesFrom.value = d;
    if (els.salesTo) els.salesTo.value = d;
    if (els.cashDate) els.cashDate.value = d;

    bindEvents();
    toggleCashReceiveBox();
    renderAll();
    focusBarcodeInput();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
