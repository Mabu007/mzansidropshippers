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
  productData.products.forEach(product=>renderProduct(product));
 }catch(error){message(suppliers,error.message||'Admin access is required.');message(products,'Sign in with an administrator account to view review queues.');}
}
function renderProduct(product){
 const node=document.createElement('article');node.className='review-card';
 const title=document.createElement('strong');title.textContent=product.name;
 const detail=document.createElement('p');
 detail.textContent=product.category+' · SKU '+product.sku+' · supplier price R'+Number(product.supplierPrice).toFixed(2)+' · suggested retail R'+Number(product.suggestedRetailPrice).toFixed(2);
 const proposal=product.proposedCommissionRule||{type:'fixed',amount:0};
 const proposed=document.createElement('p');
 proposed.textContent='Supplier proposal: '+(proposal.type==='percent'?proposal.amount+'%':'R'+Number(proposal.amount).toFixed(2))+' distributor commission.';
 const controls=document.createElement('div');controls.className='commission-controls';
 const type=document.createElement('select');type.setAttribute('aria-label','Approved commission type');
 [['fixed','Fixed rand amount'],['percent','Percentage of selling price']].forEach(([value,label])=>{const option=document.createElement('option');option.value=value;option.textContent=label;type.append(option);});
 type.value=proposal.type==='percent'?'percent':'fixed';
 const amount=document.createElement('input');amount.type='number';amount.min='0.01';amount.step='0.01';
 amount.value=Number(proposal.amount)>0?String(proposal.amount):'';amount.placeholder=type.value==='percent'?'e.g. 10':'e.g. 25';amount.setAttribute('aria-label','Commission amount');
 type.addEventListener('change',()=>{amount.placeholder=type.value==='percent'?'e.g. 10':'e.g. 25';});
 const approve=document.createElement('button');approve.className='button button-dark button-small';approve.textContent='Approve product';
 approve.addEventListener('click',()=>reviewProduct(product.id,'approve',type.value,Number(amount.value)));
 const reject=document.createElement('button');reject.className='button button-outline button-small';reject.textContent='Reject';
 reject.addEventListener('click',()=>reviewProduct(product.id,'reject'));
 controls.append(type,amount,approve,reject);node.append(title,detail,proposed,controls);products.append(node);
}
async function reviewSupplier(uid,action){
 try{await apiFetch('/api/admin/suppliers',{method:'POST',body:JSON.stringify({uid,action})});showToast('Supplier application '+action+'d.','success');await load();}
 catch(error){showToast(error.message,'error');}
}
async function reviewProduct(productId,action,commissionType,commissionAmount){
 try{
  await apiFetch('/api/admin/products',{method:'POST',body:JSON.stringify({productId,action,commissionType,commissionAmount})});
  showToast(action==='approve'?'Product approved with distributor commission.':'Product rejected.','success');await load();
 }catch(error){showToast(error.message,'error');}
}
if(!ready||!auth){message(suppliers,'Firebase is not configured.');message(products,'Firebase is not configured.');}
else onAuthStateChanged(auth,user=>user?load():location.href='/?auth=login');
