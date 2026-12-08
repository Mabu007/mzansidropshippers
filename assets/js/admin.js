import {auth,ready,onAuthStateChanged,apiFetch,showToast} from './firebase.js';
const suppliers=document.querySelector('#supplier-review-list'),products=document.querySelector('#product-review-list');
function message(node,text){node.replaceChildren();const p=document.createElement('p');p.className='muted';p.textContent=text;node.append(p);}
function card(container,title,detail,buttons){
 const node=document.createElement('article');node.className='review-card';
 const heading=document.createElement('strong');heading.textContent=title;
 const description=document.createElement('p');description.textContent=detail;node.append(heading,description);
 const actions=document.createElement('div');actions.className='review-actions';
 buttons.forEach(button=>{const b=document.createElement('button');b.className=button.primary?'button button-dark button-small':'button button-outline button-small';b.textContent=button.label;b.addEventListener('click',button.onClick);actions.append(b);});
 node.append(actions);container.append(node);
}
async function load(){
 try{
  const [supplierData,productData]=await Promise.all([apiFetch('/api/admin/suppliers'),apiFetch('/api/admin/products')]);
  suppliers.replaceChildren();
  if(!supplierData.applications.length)message(suppliers,'No supplier applications are awaiting review.');
  supplierData.applications.forEach(app=>card(suppliers,app.businessName||'Supplier application',app.email+' · '+app.status,[
   {label:'Approve supplier',primary:true,onClick:()=>reviewSupplier(app.id,'approve')},
   {label:'Reject',onClick:()=>reviewSupplier(app.id,'reject')}
  ]));
  products.replaceChildren();
  if(!productData.products.length)message(products,'No products are awaiting review.');
  productData.products.forEach(product=>card(products,product.name,product.category+' · SKU '+product.sku+' · supplier price R'+Number(product.supplierPrice).toFixed(2)+' · suggested retail R'+Number(product.suggestedRetailPrice).toFixed(2),[
   {label:'Approve product',primary:true,onClick:()=>reviewProduct(product.id,'approve')},
   {label:'Reject',onClick:()=>reviewProduct(product.id,'reject')}
  ]));
 }catch(error){message(suppliers,error.message||'Admin access is required.');message(products,'Sign in with an administrator account to view review queues.');}
}
async function reviewSupplier(uid,action){
 try{await apiFetch('/api/admin/suppliers',{method:'POST',body:JSON.stringify({uid,action})});showToast('Supplier application '+action+'d.','success');await load();}
 catch(error){showToast(error.message,'error');}
}
async function reviewProduct(productId,action){
 try{await apiFetch('/api/admin/products',{method:'POST',body:JSON.stringify({productId,action})});showToast('Product '+action+'d.','success');await load();}
 catch(error){showToast(error.message,'error');}
}
if(!ready||!auth){message(suppliers,'Firebase is not configured.');message(products,'Firebase is not configured.');}
else onAuthStateChanged(auth,user=>user?load():location.href='/?auth=login');
