import { apiFetch, showToast } from './firebase.js';

const host=location.hostname;
const slug=new URLSearchParams(location.search).get('store');
const cartKey='mz-cart-'+(slug||host);
const cart=JSON.parse(localStorage.getItem(cartKey)||'[]');
const grid=document.querySelector('#products-grid');
const count=document.querySelector('#cart-count');
let currentStore=null;

function money(value){return new Intl.NumberFormat('en-ZA',{style:'currency',currency:'ZAR'}).format(Number(value||0));}
function saveCart(){localStorage.setItem(cartKey,JSON.stringify(cart));count.textContent=String(cart.reduce((sum,item)=>sum+item.quantity,0));}
function productCard(product){
 const node=document.createElement('article');node.className='product-card';
 const visual=document.createElement('div');visual.className='product-visual';
 if(product.images?.[0])visual.style.backgroundImage='url("'+product.images[0]+'")';
 const tag=document.createElement('span');tag.className='product-category';tag.textContent=product.category||'Local product';
 const name=document.createElement('h3');name.textContent=product.storeTitle||product.name;
 const price=document.createElement('strong');price.textContent=money(product.retailPrice);
 const add=document.createElement('button');add.className='button button-dark button-full';add.textContent='Add to basket';
 add.addEventListener('click',()=>{const found=cart.find(item=>item.productId===product.productId);if(found)found.quantity+=1;else cart.push({productId:product.productId,quantity:1});saveCart();showToast('Added to your basket.','success');});
 visual.append(tag);node.append(visual,name,price,add);return node;
}
function openCheckout(){
 if(!cart.length)return showToast('Your basket is empty.');
 document.querySelector('#checkout-total').textContent='Items in basket: '+cart.reduce((sum,item)=>sum+item.quantity,0);
 document.querySelector('#checkout-modal').showModal();
}
document.querySelector('#cart-button').addEventListener('click',openCheckout);
document.querySelector('#checkout-close').addEventListener('click',()=>document.querySelector('#checkout-modal').close());
document.querySelector('#checkout-form').addEventListener('submit',async event=>{
 event.preventDefault();if(!currentStore)return showToast('Store details are not ready yet.','error');
 const button=document.querySelector('#pay-button');button.disabled=true;button.textContent='Preparing secure payment…';
 try{
  const data=new FormData(event.currentTarget);
  const result=await apiFetch('/api/checkout/create',{method:'POST',body:JSON.stringify({
   storeId:currentStore.id,items:cart,
   buyer:{firstName:data.get('firstName'),lastName:data.get('lastName'),email:data.get('email'),phone:data.get('phone')},
   deliveryAddress:{addressLine1:data.get('addressLine1'),addressLine2:data.get('addressLine2'),suburb:data.get('suburb'),city:data.get('city'),province:data.get('province'),postalCode:data.get('postalCode')}
  })});
  const postForm=document.createElement('form');postForm.method='POST';postForm.action=result.paymentUrl;postForm.hidden=true;
  for(const [name,value] of Object.entries(result.fields)){const input=document.createElement('input');input.type='hidden';input.name=name;input.value=String(value);postForm.append(input);}
  document.body.append(postForm);localStorage.removeItem(cartKey);postForm.submit();
 }catch(error){showToast(error.message||'Could not start payment.','error');button.disabled=false;button.textContent='Continue to PayFast';}
});
async function init(){
 saveCart();
 try{
  const query=slug?'?slug='+encodeURIComponent(slug):'';
  const result=await apiFetch('/api/stores/resolve'+query);currentStore=result.store;
  document.title=currentStore.name+' | MzansiDropshippers';
  document.querySelector('#store-name').textContent=currentStore.name;
  document.querySelector('#store-description').textContent=currentStore.description||'Discover products selected by '+currentStore.name+'.';
  document.querySelector('#store-logo').textContent=currentStore.name.slice(0,1).toUpperCase();
  if(currentStore.logoUrl){const image=document.querySelector('#store-logo-image');image.src=currentStore.logoUrl;image.hidden=false;document.querySelector('#store-logo').hidden=true;}
  if(currentStore.primaryColor)document.documentElement.style.setProperty('--store-accent',currentStore.primaryColor);
  grid.replaceChildren();
  if(!result.products.length)grid.innerHTML='<div class="empty-state"><h3>This store is getting ready</h3><p>Products selected by this distributor will appear here.</p></div>';
  else result.products.forEach(product=>grid.append(productCard(product)));
 }catch(error){
  document.querySelector('#store-name').textContent='Store unavailable';
  document.querySelector('#store-description').textContent=error.message;
  grid.innerHTML='<div class="empty-state"><h3>We could not find this store</h3><p>This address is not connected to an active store, or you do not have permission to preview it.</p><a class="button button-dark" href="/">Visit MzansiDropshippers</a></div>';
 }
}
init();