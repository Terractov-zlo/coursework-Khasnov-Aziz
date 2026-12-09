const $ = (selector) => document.querySelector(selector);
const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const money = (cents) =>
  new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'KZT',
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(cents / 100);
const state = { user: null, categories: [], routeId: 0 };
let toastTimer;
function toast(message) {
  $('#toast').textContent = message;
  $('#toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 4000);
}
function cart() {
  try {
    const a = JSON.parse(localStorage.getItem('shop_cart') || '[]');
    return Array.isArray(a)
      ? a
          .filter(
            (x) =>
              typeof x.productId === 'string' &&
              /^[0-9a-f-]{36}$/i.test(x.productId) &&
              Number.isInteger(x.quantity) &&
              x.quantity > 0 &&
              x.quantity <= 99,
          )
          .slice(0, 50)
      : [];
  } catch {
    return [];
  }
}
function saveCart(items) {
  localStorage.setItem('shop_cart', JSON.stringify(items));
  header();
}
function token() {
  return sessionStorage.getItem('shop_token');
}
async function api(path, { method = 'GET', body } = {}) {
  const form = body instanceof FormData;
  const response = await fetch('/api' + path, {
    method,
    headers: {
      ...(token() ? { Authorization: `Bearer ${token()}` } : {}),
      ...(!form && body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: form ? body : JSON.stringify(body) } : {}),
  });
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('Сервер вернул непонятный ответ');
  }
  if (!response.ok) {
    if (response.status === 401 && !['/auth/login', '/auth/register'].includes(path)) {
      sessionStorage.removeItem('shop_token');
      state.user = null;
      header();
      const next = location.hash.slice(1) || '/catalog';
      location.hash = '/login?next=' + encodeURIComponent(next);
      toast('Сеанс завершён. Войдите снова.');
    }
    const fields = data.error?.fields?.map((f) => `${f.path}: ${f.message}`).join('; ');
    throw new Error(fields || data.error?.message || `Ошибка ${response.status}`);
  }
  return data;
}
function header() {
  const current = location.hash || '#/catalog',
    count = cart().reduce((n, x) => n + x.quantity, 0);
  $('#header').innerHTML =
    `<div class="shell nav"><a class="brand" href="#/catalog" aria-label="СВОЁ, главная">СВОЁ<span>.</span></a><nav class="navlinks" aria-label="Главное меню"><a class="${current.includes('/catalog') ? 'active' : ''}" href="#/catalog">Каталог</a>${state.user ? `<a href="#/orders">Мои заказы</a>` : ''}${state.user?.role === 'admin' ? '<a href="#/admin">Управление</a>' : ''}</nav><div class="nav-actions">${state.user ? `<span class="small">${esc(state.user.name)}</span><button class="link-button" data-action="logout">Выйти</button>` : '<a href="#/login" class="btn outline">Войти</a>'}<a href="#/cart" class="cart-link">Корзина <span class="count" aria-label="Количество товаров">${count}</span></a></div></div>`;
}
function loading() {
  return '<div class="loading" role="status">Загружаем товары</div>';
}
function empty(title, text, button = 'В каталог', href = '#/catalog') {
  return `<div class="empty"><h2>${esc(title)}</h2><p>${esc(text)}</p><a class="btn" href="${esc(href)}">${esc(button)}</a></div>`;
}
function card(p) {
  return `<article class="product-card"><a class="product-picture" href="#/product/${p.id}" aria-label="${esc(p.name)}"><img src="${esc(p.imageUrl)}" alt="${esc(p.name)}" loading="lazy"><span class="category-tag">${esc(p.category.name)}</span></a><div class="product-body"><p class="muted">Коллекция СВОЁ</p><h3><a href="#/product/${p.id}">${esc(p.name)}</a></h3><div class="product-bottom"><span class="price">${money(p.priceCents)}</span><button class="add" data-action="add" data-id="${p.id}" ${p.stock === 0 ? 'disabled' : ''}>${p.stock ? 'В корзину' : 'Нет в наличии'}</button></div><span class="stock ${!p.stock ? 'empty' : ''}">${p.stock ? 'В наличии' : 'Ожидаем поступление'}</span></div></article>`;
}
async function catalog(params) {
  const query = new URLSearchParams(params);
  query.delete('next');
  const result = await api('/products?' + query.toString());
  const category = params.get('category') || '';
  return `<div class="shell section"><section class="hero"><div class="hero-copy"><div class="eyebrow">Для вашего ритма</div><h1>Меньше лишнего.<br>Больше своего.</h1><p>Вещи, с которыми удобно работать, отдыхать и начинать новый день.</p><a href="#catalog-products" class="btn" data-action="scroll-products">Выбрать своё</a></div><div class="hero-art"><img src="/assets/headphones.svg" alt="Беспроводные наушники"><span class="hero-note">Продумано до мелочей</span></div></section><div class="section-heading" id="catalog-products"><h2>Найдите своё</h2><span class="catalog-count">Товаров: ${result.pagination.total}</span></div><div class="chips"><button class="chip ${!category ? 'active' : ''}" data-action="category" data-slug="">Все товары</button>${state.categories.map((c) => `<button class="chip ${category === c.slug ? 'active' : ''}" data-action="category" data-slug="${esc(c.slug)}">${esc(c.name)}</button>`).join('')}</div><form class="toolbar" id="filters"><label>Что ищем?<input name="q" placeholder="Название или описание" value="${esc(params.get('q') || '')}" aria-label="Поиск товаров"></label><label>Сортировка<select name="sort">${[
    ['new', 'Сначала новые'],
    ['price_asc', 'Дешевле'],
    ['price_desc', 'Дороже'],
    ['name', 'По названию'],
  ]
    .map(
      ([v, t]) =>
        `<option value="${v}" ${(params.get('sort') || 'new') === v ? 'selected' : ''}>${t}</option>`,
    )
    .join(
      '',
    )}</select></label><label>Цена от, ₸<input name="min" type="number" min="0" step="1" value="${params.has('min') ? esc(Number(params.get('min')) / 100) : ''}"></label><label>Цена до, ₸<input name="max" type="number" min="0" step="1" value="${params.has('max') ? esc(Number(params.get('max')) / 100) : ''}"></label><button class="btn dark">Найти</button></form>${result.data.length ? `<div class="product-grid">${result.data.map(card).join('')}</div>` : empty('Ничего не нашлось', 'Попробуйте изменить запрос или диапазон цены.', 'Сбросить фильтры')}${result.pagination.pages > 1 ? `<div class="pagination"><button class="btn outline" data-action="page" data-page="${result.pagination.page - 1}" ${result.pagination.page <= 1 ? 'disabled' : ''}>Назад</button><span>${result.pagination.page} / ${result.pagination.pages}</span><button class="btn outline" data-action="page" data-page="${result.pagination.page + 1}" ${result.pagination.page >= result.pagination.pages ? 'disabled' : ''}>Далее</button></div>` : ''}</div>`;
}
async function product(id) {
  const { data: p } = await api('/products/' + id);
  return `<div class="shell section"><div class="breadcrumb"><a href="#/catalog">Каталог</a><span>/</span><span>${esc(p.category.name)}</span></div><div class="detail"><div class="detail-art"><img src="${esc(p.imageUrl)}" alt="${esc(p.name)}"></div><div class="detail-info"><div class="eyebrow">${esc(p.category.name)}</div><h1>${esc(p.name)}</h1><p class="description">${esc(p.description)}</p><span class="price">${money(p.priceCents)}</span><span class="stock ${!p.stock ? 'empty' : ''}">${p.stock ? `В наличии: ${p.stock} шт.` : 'Нет в наличии'}</span><button class="btn" data-action="add" data-id="${p.id}" ${!p.stock ? 'disabled' : ''}>Добавить в корзину</button><div class="facts"><div>Оплата <span>при получении</span></div><div>Наличие <span>проверяется при оформлении</span></div><div>Заказы <span>сохраняются в вашем аккаунте</span></div></div></div></div></div>`;
}
function authPage(register, params) {
  return `<div class="shell section"><div class="panel form-wrap"><div class="eyebrow">Личное пространство</div><h1>${register ? 'Создать аккаунт' : 'С возвращением'}</h1><p class="muted">${register ? 'Сохраняйте заказы и возвращайтесь за новыми находками.' : 'Войдите, чтобы оформить заказ или посмотреть покупки.'}</p><form id="auth-form" data-register="${register ? '1' : '0'}" data-next="${esc(params.get('next') || '/catalog')}">${register ? '<label class="field">Имя<input name="name" autocomplete="name" required maxlength="100"></label>' : ''}<label class="field">Email<input name="email" type="email" autocomplete="email" required maxlength="254"></label><label class="field">Пароль<input name="password" type="password" autocomplete="${register ? 'new-password' : 'current-password'}" minlength="${register ? 10 : 1}" maxlength="128" required></label>${register ? '<p class="small muted">Не менее 10 символов.</p>' : ''}<p class="form-note" role="alert"></p><button class="btn" type="submit">${register ? 'Зарегистрироваться' : 'Войти'}</button></form><p class="form-foot">${register ? 'Уже есть аккаунт?' : 'Впервые здесь?'} <a href="#/${register ? 'login' : 'register'}?next=${encodeURIComponent(params.get('next') || '/catalog')}">${register ? 'Войти' : 'Зарегистрироваться'}</a></p></div></div>`;
}
async function cartProducts() {
  return Promise.all(
    cart().map(async (item) => {
      try {
        return { ...item, product: (await api('/products/' + item.productId)).data };
      } catch {
        return { ...item, product: null };
      }
    }),
  );
}
function summary(items, checkout = false) {
  const total = items.reduce((n, x) => n + (x.product?.priceCents || 0) * x.quantity, 0);
  return `<aside class="panel summary"><h2>Ваш заказ</h2><div class="summary-line"><span>Количество товаров</span><span>${items.reduce((n, x) => n + x.quantity, 0)}</span></div><div class="summary-line"><span>Оплата</span><span>При получении</span></div><div class="summary-line total"><span>Итого</span><span>${money(total)}</span></div>${!checkout ? '<a class="btn" href="#/checkout">Оформить заказ</a>' : ''}<p class="muted">Окончательная сумма и наличие проверяются при оформлении.</p></aside>`;
}
async function cartPage() {
  const items = await cartProducts();
  if (!items.length)
    return `<div class="shell section">${empty('Корзина пока пуста', 'Здесь появятся вещи, которые вы выберете.')}</div>`;
  return `<div class="shell section"><div class="section-heading"><h1>Ваша корзина</h1><a class="link-button" href="#/catalog">Продолжить покупки</a></div><div class="cart-layout"><div class="panel">${items.map((x) => `<div class="cart-row"><img class="cart-thumb" src="${esc(x.product?.imageUrl || '/assets/notebook.svg')}" alt=""><div><h3>${x.product ? `<a href="#/product/${x.productId}">${esc(x.product.name)}</a>` : 'Товар недоступен'}</h3><p class="small muted">${x.product ? money(x.product.priceCents) + ' за штуку' : 'Удалите товар из корзины'}</p><button class="link-button danger" data-action="remove" data-id="${x.productId}">Удалить</button></div><div class="qty"><button data-action="qty" data-id="${x.productId}" data-delta="-1" aria-label="Уменьшить количество" ${x.quantity <= 1 ? 'disabled' : ''}>−</button><span>${x.quantity}</span><button data-action="qty" data-id="${x.productId}" data-delta="1" aria-label="Увеличить количество" ${x.quantity >= Math.min(99, x.product?.stock || 0) ? 'disabled' : ''}>+</button></div><span class="price">${money((x.product?.priceCents || 0) * x.quantity)}</span></div>`).join('')}</div>${summary(items)}</div></div>`;
}
async function checkout() {
  if (!state.user) {
    location.hash = '/login?next=' + encodeURIComponent('/checkout');
    return '';
  }
  const items = await cartProducts();
  if (!items.length) {
    location.hash = '/cart';
    return '';
  }
  if (items.some((x) => !x.product || x.quantity > x.product.stock))
    return `<div class="shell section">${empty('Наличие изменилось', 'Проверьте товары и количество в корзине.', 'Проверить корзину', '#/cart')}</div>`;
  return `<div class="shell section"><div class="breadcrumb"><a href="#/cart">Корзина</a><span>/</span><span>Оформление</span></div><h1>Почти ваше</h1><div class="checkout-layout"><form class="panel" id="checkout-form"><h2>Данные получателя</h2><label class="field">Имя получателя<input name="recipient" autocomplete="name" required maxlength="100" value="${esc(state.user.name)}"></label><label class="field">Телефон<input name="phone" type="tel" autocomplete="tel" placeholder="+7 700 000 00 00" required minlength="7" maxlength="25"></label><label class="field">Адрес<textarea name="address" autocomplete="street-address" placeholder="Город, улица, дом, квартира" required maxlength="500"></textarea></label><p class="small muted">Учебный магазин: платёжные данные не запрашиваются, заказ сохраняется в личном кабинете.</p><p class="form-note" role="alert"></p><button class="btn">Подтвердить заказ</button></form>${summary(items, true)}</div></div>`;
}
async function ordersPage() {
  if (!state.user) {
    location.hash = '/login?next=' + encodeURIComponent('/orders');
    return '';
  }
  const { data } = await api('/orders');
  return `<div class="shell section"><div class="section-heading"><h1>${state.user.role === 'admin' ? 'Заказы магазина' : 'Мои заказы'}</h1><a class="link-button" href="#/catalog">В каталог</a></div>${data.length ? data.map((o) => `<article class="panel order-card"><div class="order-top"><div><h2>Заказ № ${esc(o.id.slice(0, 8).toUpperCase())}</h2><span class="small muted">${new Date(o.createdAt).toLocaleString('ru-RU', { timeZone: 'Asia/Qyzylorda' })}</span></div><span class="badge">${{ NEW: 'Принят', PROCESSING: 'В обработке', SHIPPED: 'Отправлен', COMPLETED: 'Завершён', CANCELLED: 'Отменён' }[o.status] || esc(o.status)}</span></div>${o.items.map((x) => `<div class="order-line"><span>${esc(x.name)} × ${x.quantity}</span><span>${money(x.priceCents * x.quantity)}</span></div>`).join('')}<div class="order-address">${esc(o.recipient)} · ${esc(o.phone)}<br>${esc(o.address)}</div><p class="order-total">Итого ${money(o.totalCents)}</p></article>`).join('') : empty('Здесь будут ваши заказы', 'Выберите товары в каталоге и оформите первую покупку.')}</div>`;
}
async function admin() {
  if (!state.user) {
    location.hash = '/login?next=' + encodeURIComponent('/admin');
    return '';
  }
  if (state.user.role !== 'admin')
    return `<div class="shell section">${empty('Доступ ограничен', 'Эта страница доступна администратору магазина.')}</div>`;
  const { data } = await api('/admin/products?all=1&limit=60');
  return `<div class="shell section"><div class="section-heading"><div><div class="eyebrow">Рабочее пространство</div><h1>Управление товарами</h1></div><button class="btn" data-action="edit-product">Добавить товар</button></div><p class="muted">Изменения сразу появятся в каталоге. Скрытый товар сохраняется в истории заказов.</p><div class="panel admin-table-wrap"><table class="admin-table"><thead><tr><th>Товар</th><th>Цена</th><th>Остаток</th><th>Статус</th><th>Действия</th></tr></thead><tbody>${data.map((p) => `<tr><td><div class="admin-preview"><img src="${esc(p.imageUrl)}" alt=""><span>${esc(p.name)}<br><span class="muted small">${esc(p.category.name)}</span></span></div></td><td>${money(p.priceCents)}</td><td>${p.stock} шт.</td><td>${p.active ? 'В каталоге' : 'Скрыт'}</td><td><div class="admin-actions"><button class="link-button" data-action="edit-product" data-id="${p.id}">Изменить</button>${p.active ? `<button class="link-button danger" data-action="delete-product" data-id="${p.id}">Скрыть</button>` : ''}</div></td></tr>`).join('')}</tbody></table></div></div>`;
}
async function productDialog(id) {
  const p = id ? (await api('/admin/products/' + id)).data : null;
  const dialog = $('#product-dialog');
  dialog.innerHTML = `<div class="dialog-head"><h2>${p ? 'Редактирование' : 'Новый товар'}</h2><button class="close" data-action="close-dialog" aria-label="Закрыть">×</button></div><form id="product-form" data-id="${id || ''}"><label class="field">Название<input name="name" required maxlength="140" value="${esc(p?.name || '')}"></label><label class="field">Описание<textarea name="description" required maxlength="3000">${esc(p?.description || '')}</textarea></label><div class="form-grid"><label class="field">Цена, ₸<input name="price" type="number" min="0.01" max="1000000" step="0.01" required value="${p ? p.priceCents / 100 : ''}"></label><label class="field">Остаток, шт.<input name="stock" type="number" min="0" max="100000" step="1" required value="${p?.stock ?? 0}"></label></div><label class="field">Категория<select name="categoryId">${state.categories.map((c) => `<option value="${c.id}" ${c.id === p?.categoryId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label><label class="field">Изображение<input name="image" type="file" accept="image/jpeg,image/png,image/webp"><span class="upload-note">JPEG, PNG или WebP. Не больше 2 МБ.</span></label>${p ? `<label class="check-field"><input type="checkbox" name="active" ${p.active ? 'checked' : ''}>Показывать в каталоге</label>` : ''}<p class="form-note" role="alert"></p><button class="btn">Сохранить товар</button></form>`;
  dialog.showModal();
}
async function render() {
  const run = ++state.routeId;
  header();
  $('#main').innerHTML = loading();
  const raw = location.hash.replace(/^#/, '') || '/catalog';
  const [path, query = ''] = raw.split('?');
  const params = new URLSearchParams(query);
  try {
    let html;
    if (path === '/catalog' || path === '/') html = await catalog(params);
    else if (path.startsWith('/product/')) html = await product(path.split('/')[2]);
    else if (path === '/login' || path === '/register')
      html = authPage(path === '/register', params);
    else if (path === '/cart') html = await cartPage();
    else if (path === '/checkout') html = await checkout();
    else if (path === '/orders') html = await ordersPage();
    else if (path === '/admin') html = await admin();
    else
      html = `<div class="shell section">${empty('Страница не найдена', 'Вернитесь к каталогу и выберите своё.')}</div>`;
    if (run === state.routeId) {
      $('#main').innerHTML = html;
      window.scrollTo({ top: 0 });
    }
  } catch (e) {
    if (run === state.routeId)
      $('#main').innerHTML =
        `<div class="shell section"><div class="error-panel"><h2>Не удалось загрузить страницу</h2><p>${esc(e.message)}</p><button class="btn outline" data-action="retry">Повторить</button></div></div>`;
  }
}
document.addEventListener('click', async (event) => {
  const b = event.target.closest('[data-action]');
  if (!b) return;
  const action = b.dataset.action;
  try {
    if (action === 'scroll-products') {
      event.preventDefault();
      $('#catalog-products').scrollIntoView({ behavior: 'smooth' });
    }
    if (action === 'retry') await start();
    if (action === 'logout') {
      b.disabled = true;
      try {
        await api('/auth/logout', { method: 'POST' });
      } finally {
        sessionStorage.removeItem('shop_token');
        sessionStorage.removeItem('shop_checkout');
        state.user = null;
        location.hash = '/catalog';
        header();
        toast('Вы вышли из аккаунта');
      }
    }
    if (action === 'category' || action === 'page') {
      const params = new URLSearchParams(location.hash.split('?')[1] || '');
      if (action === 'category') {
        b.dataset.slug ? params.set('category', b.dataset.slug) : params.delete('category');
        params.delete('page');
      } else params.set('page', b.dataset.page);
      location.hash = '/catalog?' + params;
    }
    if (action === 'add') {
      b.disabled = true;
      const p = (await api('/products/' + b.dataset.id)).data;
      const items = cart(),
        item = items.find((x) => x.productId === p.id);
      if ((item?.quantity || 0) >= Math.min(99, p.stock))
        throw new Error('Больше товара нет в наличии');
      if (item) item.quantity++;
      else items.push({ productId: p.id, quantity: 1 });
      saveCart(items);
      toast('Товар добавлен в корзину');
    }
    if (action === 'remove') {
      saveCart(cart().filter((x) => x.productId !== b.dataset.id));
      await render();
    }
    if (action === 'qty') {
      const items = cart(),
        item = items.find((x) => x.productId === b.dataset.id);
      if (item) item.quantity = Math.min(99, Math.max(1, item.quantity + Number(b.dataset.delta)));
      saveCart(items);
      await render();
    }
    if (action === 'edit-product') await productDialog(b.dataset.id);
    if (action === 'close-dialog') $('#product-dialog').close();
    if (action === 'delete-product') {
      if (confirm('Скрыть товар из каталога? История заказов сохранится.')) {
        await api('/admin/products/' + b.dataset.id, { method: 'DELETE' });
        toast('Товар скрыт');
        await render();
      }
    }
  } catch (e) {
    toast(e.message);
  } finally {
    if (b.isConnected) b.disabled = false;
  }
});
document.addEventListener('submit', async (event) => {
  const f = event.target;
  if (!f.matches('#filters,#auth-form,#checkout-form,#product-form')) return;
  event.preventDefault();
  const data = new FormData(f),
    button = f.querySelector('button[type="submit"],button.btn');
  if (button) button.disabled = true;
  const note = f.querySelector('.form-note');
  if (note) note.textContent = '';
  try {
    if (f.id === 'filters') {
      const params = new URLSearchParams(location.hash.split('?')[1] || '');
      for (const key of ['q', 'sort'])
        data.get(key) ? params.set(key, data.get(key)) : params.delete(key);
      for (const key of ['min', 'max'])
        data.get(key) !== ''
          ? params.set(key, String(Math.round(Number(data.get(key)) * 100)))
          : params.delete(key);
      params.delete('page');
      location.hash = '/catalog?' + params;
    }
    if (f.id === 'auth-form') {
      const body = { email: data.get('email'), password: data.get('password') };
      if (f.dataset.register === '1')
        await api('/auth/register', { method: 'POST', body: { ...body, name: data.get('name') } });
      const logged = await api('/auth/login', { method: 'POST', body });
      sessionStorage.setItem('shop_token', logged.accessToken);
      state.user = logged.user;
      const next = f.dataset.next;
      location.hash = next?.startsWith('/') ? next : '/catalog';
      header();
      toast('Вы вошли в аккаунт');
    }
    if (f.id === 'checkout-form') {
      const body = {
        recipient: data.get('recipient').trim(),
        phone: data.get('phone').trim(),
        address: data.get('address').trim(),
        items: cart(),
      };
      let pending;
      try {
        pending = JSON.parse(sessionStorage.getItem('shop_checkout'));
      } catch {}
      const fingerprint = JSON.stringify(body);
      const clientKey =
        pending?.fingerprint === fingerprint ? pending.clientKey : crypto.randomUUID();
      sessionStorage.setItem('shop_checkout', JSON.stringify({ fingerprint, clientKey }));
      await api('/orders', { method: 'POST', body: { ...body, clientKey } });
      saveCart([]);
      sessionStorage.removeItem('shop_checkout');
      location.hash = '/orders';
      toast('Заказ принят. Спасибо!');
    }
    if (f.id === 'product-form') {
      const raw = String(data.get('price'));
      if (!/^\d+(\.\d{1,2})?$/.test(raw))
        throw new Error('Укажите цену с точностью до двух знаков');
      const [whole, fraction = ''] = raw.split('.');
      const body = {
        name: data.get('name'),
        description: data.get('description'),
        priceCents: Number(whole) * 100 + Number(fraction.padEnd(2, '0')),
        stock: Number(data.get('stock')),
        categoryId: data.get('categoryId'),
      };
      const file = data.get('image');
      if (file?.size) {
        if (file.size > 2 * 1024 * 1024) throw new Error('Изображение не больше 2 МБ');
        const imageForm = new FormData();
        imageForm.set('image', file);
        body.imageId = (await api('/admin/images', { method: 'POST', body: imageForm })).data.id;
      }
      if (f.dataset.id) body.active = data.get('active') === 'on';
      await api('/admin/products' + (f.dataset.id ? '/' + f.dataset.id : ''), {
        method: f.dataset.id ? 'PATCH' : 'POST',
        body,
      });
      $('#product-dialog').close();
      toast('Товар сохранён');
      await render();
    }
  } catch (e) {
    if (note) note.textContent = e.message;
    else toast(e.message);
  } finally {
    if (button?.isConnected) button.disabled = false;
  }
});
window.addEventListener('hashchange', render);
window.addEventListener('storage', header);
async function start() {
  header();
  try {
    state.categories = (await api('/categories')).data;
    if (token())
      try {
        state.user = (await api('/auth/me')).data;
      } catch {}
    await render();
  } catch (e) {
    $('#main').innerHTML =
      `<div class="shell section"><div class="error-panel"><h2>Магазин временно недоступен</h2><p>${esc(e.message)}</p><button class="btn" data-action="retry">Повторить</button></div></div>`;
  }
}
start();
