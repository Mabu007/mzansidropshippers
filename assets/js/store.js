import { apiFetch, showToast } from './firebase.js';
const host = location.hostname;
const previewSlug = new URLSearchParams(location.search).get('store');
const cartKey = 'mz-cart-' + (previewSlug || host);
const cart = JSON.parse(localStorage.getItem(cartKey) || '[]');
const grid = document.querySelector('#products-grid');
const count = document.querySelector('#cart-count');
function saveCart() { localStorage.setItem(cartKey, JSON.stringify(cart)); count.textContent = String(cart.reduce((sum, item) => sum + item.quantity, 0)); }
function card(product) {
  const node = document.createElement('article'); node.className = 'product-card';
  const visual = document.createElement('div'); visual.className = 'product-visual';
  if (product.images?.[0]) visual.style.backgroundImage = 'url("' + product.images[0] + '")';
  const tag = document.createElement('span'); tag.className = 'product-category'; tag.textContent = product.category || 'Local product';
  const name = document.createElement('h3'); name.textContent = product.storeTitle || product.name;
  const price = document.createElement('strong'); price.textContent = new Intl.NumberFormat('en-ZA',{style:'currency',currency:'ZAR'}).format(product.retailPrice);
  const add = document.createElement('button'); add.className = 'button button-dark button-full'; add.textContent = 'Add to basket';
  add.addEventListener('click', () => { const found = cart.find(item => item.productId === product.productId); if (found) found.quantity += 1; else cart.push({productId:product.productId,quantity:1}); saveCart(); showToast('Added to your basket.','success'); });
  visual.append(tag); node.append(visual,name,price,add); return node;
}
async function init() {
  saveCart();
  try {
    const query = previewSlug ? '?slug=' + encodeURIComponent(previewSlug) : '';
    const result = await apiFetch('/api/stores/resolve' + query);
    const store = result.store; document.title = store.name + ' | MzansiDropshippers';
    document.querySelector('#store-name').textContent = store.name;
    document.querySelector('#store-description').textContent = store.description || 'Discover products selected by ' + store.name + '.';
    document.querySelector('#store-logo').textContent = store.name.slice(0,1).toUpperCase();
    if (store.logoUrl) { const image=document.querySelector('#store-logo-image'); image.src=store.logoUrl; image.hidden=false; document.querySelector('#store-logo').hidden=true; }
    if (store.primaryColor) document.documentElement.style.setProperty('--store-accent',store.primaryColor);
    grid.replaceChildren();
    if (!result.products.length) grid.innerHTML='<div class="empty-state"><h3>This store is getting ready</h3><p>Products selected by this distributor will appear here.</p></div>';
    else result.products.forEach(product => grid.append(card(product)));
  } catch (error) {
    document.querySelector('#store-name').textContent='Store unavailable';
    document.querySelector('#store-description').textContent=error.message;
    grid.innerHTML='<div class="empty-state"><h3>We could not find this store</h3><p>This address is not connected to an active storefront, or you do not have permission to preview it.</p><a class="button button-dark" href="/">Visit MzansiDropshippers</a></div>';
  }
}
document.querySelector('#cart-button').addEventListener('click',()=>showToast(cart.length ? 'Basket saved on this device. Checkout is the next commerce slice.' : 'Your basket is empty.'));
init();