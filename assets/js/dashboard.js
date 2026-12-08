import {auth,ready,onAuthStateChanged,signOut,apiFetch,showToast} from './firebase.js';
const gate=document.querySelector('#login-gate'),panel=document.querySelector('#dashboard-panel');
let stores=[];
let selectedDomain=null;
function showGate(message){gate.hidden=false;panel.hidden=true;gate.querySelector('p').textContent=message;}
function displayDomain(result){
 const box=document.querySelector('#domain-result');box.replaceChildren();box.hidden=false;
 const title=document.createElement('strong');title.textContent=result.hostname+' · '+result.status.replaceAll('_',' ');box.append(title);
 const intro=document.createElement('p');intro.textContent=result.verified?'Your domain is active. HTTPS is managed by Vercel.':'Add the DNS records below at your domain provider. Then click Verify domain.';box.append(intro);
 const records=[];
 for(const item of result.verification||[])records.push({type:item.type||'TXT',name:item.domain||item.name||'',value:item.value||''});
 for(const item of result.recommendedCNAME||[])records.push({type:'CNAME',name:'Use the hostname Vercel specifies',value:item.value||''});
 for(const item of result.recommendedIPv4||[])records.push({type:'A',name:'@ (apex record, when applicable)',value:item.value||''});
 if(records.length){
  const table=document.createElement('div');table.className='dns-records';
  records.forEach(record=>{const row=document.createElement('div');row.className='dns-record';for(const value of [record.type,record.name,record.value]){const cell=document.createElement('span');cell.textContent=value;row.append(cell);}table.append(row);});
  box.append(table);
 }else if(!result.verified){const note=document.createElement('p');note.textContent='Vercel has not returned a DNS challenge yet. Check the Vercel project and try verification again.';box.append(note);}
 document.querySelector('#domain-status').textContent=result.message||result.status;
 document.querySelector('#verify-domain').disabled=result.verified===true;
 document.querySelector('#remove-domain').disabled=false;
}
function fillDomainStores(){
 const select=document.querySelector('#domain-store');select.replaceChildren();
 stores.forEach(store=>{const option=document.createElement('option');option.value=store.id;option.textContent=store.name;select.append(option);});
 const current=stores.find(store=>store.customDomain);
 if(current){selectedDomain={storeId:current.id,hostname:current.customDomain};document.querySelector('#domain-status').textContent=current.customDomain+' · '+(current.domainStatus||'connected');document.querySelector('#remove-domain').disabled=false;document.querySelector('#verify-domain').disabled=current.domainStatus==='active';}
}

const nextFulfilmentStatuses={
 awaiting_acceptance:['accepted','rejected'],
 accepted:['processing'],
 processing:['ready_for_dispatch'],
 ready_for_dispatch:['dispatched'],
 dispatched:['in_transit','delivered'],
 in_transit:['delivered']
};
function addressText(address){
 return [address.addressLine1,address.addressLine2,address.suburb,address.city,address.province,address.postalCode].filter(Boolean).join(', ');
}
async function loadSupplierOrders(){
 const container=document.querySelector('#supplier-order-list');
 if(!container)return;
 try{
  const result=await apiFetch('/api/fulfilment/mine');
  container.replaceChildren();
  if(!result.fulfilments.length){
   const empty=document.createElement('p');empty.className='muted';empty.textContent='No paid orders require your fulfilment yet.';container.append(empty);return;
  }
  result.fulfilments.forEach(order=>{
   const card=document.createElement('article');card.className='review-card';
   const heading=document.createElement('strong');heading.textContent='Order '+order.orderId.slice(0,10).toUpperCase()+' · '+order.status.replaceAll('_',' ');
   const customer=document.createElement('p');customer.textContent='Customer: '+order.customer.firstName+' '+order.customer.lastName+(order.customer.phone?' · '+order.customer.phone:'');
   const address=document.createElement('p');address.textContent='Deliver to: '+addressText(order.deliveryAddress);
   const items=document.createElement('p');items.textContent=(order.items||[]).map(item=>item.quantity+' × '+item.productName).join(' · ');
   const actions=document.createElement('div');actions.className='fulfilment-actions';
   const allowed=nextFulfilmentStatuses[order.status]||[];
   if(allowed.length){
    const select=document.createElement('select');select.setAttribute('aria-label','Next fulfilment status');
    allowed.forEach(status=>{const option=document.createElement('option');option.value=status;option.textContent=status.replaceAll('_',' ');select.append(option);});
    const tracking=document.createElement('input');tracking.placeholder='Tracking number (required at dispatch)';tracking.value=order.trackingNumber||'';
    const trackingUrl=document.createElement('input');trackingUrl.placeholder='Tracking URL (optional)';trackingUrl.value=order.trackingUrl||'';
    const update=document.createElement('button');update.className='button button-dark button-small';update.textContent='Update order';
    update.addEventListener('click',async()=>{
     update.disabled=true;
     try{
      await apiFetch('/api/fulfilment/update',{method:'POST',body:JSON.stringify({
       fulfilmentId:order.id,status:select.value,trackingNumber:tracking.value,trackingUrl:trackingUrl.value
      })});
      showToast('Order updated to '+select.value.replaceAll('_',' ')+'.','success');
      await loadSupplierOrders();
     }catch(error){showToast(error.message,'error');update.disabled=false;}
    });
    actions.append(select,tracking,trackingUrl,update);
   }else{
    const done=document.createElement('span');done.className='muted';done.textContent=order.status==='rejected'?'Supplier declined this order. Contact platform support to resolve it.':'No further supplier action is available.';
    actions.append(done);
   }
   card.append(heading,customer,address,items,actions);container.append(card);
  });
 }catch(error){
  container.replaceChildren();const p=document.createElement('p');p.className='muted';p.textContent=error.message||'Unable to load supplier orders.';container.append(p);
 }
}


function zar(value){
 return new Intl.NumberFormat('en-ZA',{style:'currency',currency:'ZAR'}).format(Number(value||0));
}
async function loadDistributorOverview(){
 const panel=document.querySelector('#distributor-overview');
 if(!panel)return;
 panel.hidden=false;
 try{
  const result=await apiFetch('/api/distributor/overview');
  const summary=result.summary;
  document.querySelector('#metric-orders').textContent=String(summary.totalOrders);
  document.querySelector('#metric-sales').textContent=zar(summary.totalSales);
  document.querySelector('#metric-pending').textContent=zar(summary.pendingFulfilmentCommission+summary.pendingReturnPeriodCommission);
  document.querySelector('#metric-settled').textContent=zar(summary.settledCommission);
  const list=document.querySelector('#distributor-order-list');list.replaceChildren();
  if(!result.orders.length){const empty=document.createElement('p');empty.className='muted';empty.textContent='Your first customer order will appear here.';list.append(empty);return;}
  result.orders.forEach(order=>{
   const row=document.createElement('div');row.className='list-row';
   const left=document.createElement('div');
   const title=document.createElement('strong');title.textContent='Order '+order.id.slice(0,10).toUpperCase()+' · '+order.status.replaceAll('_',' ');
   const details=document.createElement('p');details.textContent=order.storeSlug+' · '+order.itemCount+' item(s) · '+(order.createdAt?new Date(order.createdAt).toLocaleDateString('en-ZA'):'Date pending');
   left.append(title,details);
   const total=document.createElement('strong');total.textContent=zar(order.total);
   row.append(left,total);list.append(row);
  });
 }catch(error){
  panel.querySelector('#distributor-order-list').textContent=error.message||'Sales data is not available yet.';
 }
}

async function load(user){
 try{
  const result=await apiFetch('/api/account/me');const profile=result.user;
  gate.hidden=true;panel.hidden=false;document.querySelector('#profile-name').textContent=profile.name||profile.email;
  document.querySelector('#welcome-name').textContent=profile.name?.split(' ')[0]||'there';
  document.querySelector('#role-label').textContent=profile.role;
  document.querySelector('#store-section').hidden=profile.role!=='distributor'&&profile.role!=='admin';
  document.querySelector('#distributor-overview').hidden=profile.role!=='distributor';
  if(profile.role==='distributor')await loadDistributorOverview();
  document.querySelector('#supplier-section').hidden=profile.role!=='supplier'&&profile.role!=='admin';
  document.querySelector('#admin-section').hidden=profile.role!=='admin';
  if(profile.role==='supplier'||profile.role==='admin')await loadSupplierOrders();
  if(profile.role==='distributor'||profile.role==='admin'){
   const data=await apiFetch('/api/stores/mine');stores=data.stores||[];const list=document.querySelector('#store-list');list.replaceChildren();
   if(!stores.length){const p=document.createElement('p');p.className='muted';p.textContent='No store created yet. Create your first storefront below.';list.append(p);}
   stores.forEach(store=>{const row=document.createElement('div');row.className='list-row';const left=document.createElement('div');const name=document.createElement('strong');name.textContent=store.name;const meta=document.createElement('p');meta.textContent=store.status+' · '+store.slug+'.mzansidropshippers.co.za'+(store.customDomain?' · '+store.customDomain:'');left.append(name,meta);const link=document.createElement('a');link.className='button button-outline button-small';link.href='/store.html?store='+encodeURIComponent(store.slug);link.textContent='Preview';row.append(left,link);list.append(row);});
   fillDomainStores();
  }
 }catch(error){showGate(error.message||'Complete your account setup to continue.');}
}
document.querySelector('#create-store-form').addEventListener('submit',async event=>{event.preventDefault();const button=event.currentTarget.querySelector('button');button.disabled=true;try{const data=new FormData(event.currentTarget);const result=await apiFetch('/api/stores/create',{method:'POST',body:JSON.stringify({name:data.get('name'),slug:data.get('slug'),description:data.get('description')})});showToast('Your store has been created.','success');event.currentTarget.reset();const row=document.createElement('div');row.className='list-row';const left=document.createElement('div');const title=document.createElement('strong');title.textContent=result.store.name;const info=document.createElement('p');info.textContent=result.store.slug+'.mzansidropshippers.co.za · draft';left.append(title,info);const link=document.createElement('a');link.href='/store.html?store='+encodeURIComponent(result.store.slug);link.className='button button-outline button-small';link.textContent='Preview';row.append(left,link);document.querySelector('#store-list').append(row);stores.push(result.store);fillDomainStores();}catch(error){showToast(error.message,'error');}finally{button.disabled=false;}});
document.querySelector('#product-form').addEventListener('submit',async event=>{event.preventDefault();const button=event.currentTarget.querySelector('button');button.disabled=true;try{const data=new FormData(event.currentTarget);await apiFetch('/api/catalog/products',{method:'POST',body:JSON.stringify({name:data.get('name'),sku:data.get('sku'),category:data.get('category'),description:data.get('description'),supplierPrice:Number(data.get('supplierPrice')),suggestedRetailPrice:Number(data.get('suggestedRetailPrice')),minRetailPrice:Number(data.get('minRetailPrice')),stock:Number(data.get('stock')),commissionType:data.get('commissionType'),commissionAmount:Number(data.get('commissionAmount'))})});showToast('Product submitted for approval.','success');event.currentTarget.reset();}catch(error){showToast(error.message,'error');}finally{button.disabled=false;}});
document.querySelector('#domain-form').addEventListener('submit',async event=>{
 event.preventDefault();const button=document.querySelector('#connect-domain');button.disabled=true;button.textContent='Connecting…';
 try{const data=new FormData(event.currentTarget);const result=await apiFetch('/api/domains/connect',{method:'POST',body:JSON.stringify({storeId:data.get('storeId'),hostname:data.get('hostname')})});selectedDomain={storeId:data.get('storeId'),hostname:result.hostname};displayDomain(result);showToast(result.verified?'Domain connected.':'Domain added. Configure DNS to verify it.','success');}
 catch(error){showToast(error.message,'error');}finally{button.disabled=false;button.textContent='Connect domain';}
});
document.querySelector('#verify-domain').addEventListener('click',async()=>{
 if(!selectedDomain)return showToast('Connect a domain first.','error');const button=document.querySelector('#verify-domain');button.disabled=true;
 try{const result=await apiFetch('/api/domains/verify',{method:'POST',body:JSON.stringify(selectedDomain)});displayDomain(result);showToast(result.verified?'Domain verified.':'Domain is still waiting for DNS verification.');}
 catch(error){showToast(error.message,'error');}finally{button.disabled=false;}
});
document.querySelector('#remove-domain').addEventListener('click',async()=>{
 if(!selectedDomain)return showToast('No domain is selected.');if(!confirm('Disconnect '+selectedDomain.hostname+' from this store?'))return;
 const button=document.querySelector('#remove-domain');button.disabled=true;
 try{await apiFetch('/api/domains/remove',{method:'POST',body:JSON.stringify(selectedDomain)});selectedDomain=null;document.querySelector('#domain-result').hidden=true;document.querySelector('#domain-status').textContent='No custom domain connected.';document.querySelector('#verify-domain').disabled=true;showToast('Domain disconnected.','success');}
 catch(error){showToast(error.message,'error');}finally{button.disabled=false;}
});
document.querySelector('#sign-out').addEventListener('click',async()=>{if(auth)await signOut(auth);location.href='/';});
if(!ready||!auth)showGate('Firebase is not configured. Add your Firebase Web App settings in assets/js/config.js.');else onAuthStateChanged(auth,user=>user?load(user):showGate('Sign in or create an account to access your workspace.'));
