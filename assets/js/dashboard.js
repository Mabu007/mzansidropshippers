import {auth,ready,onAuthStateChanged,signOut,apiFetch,showToast} from './firebase.js';
const gate=document.querySelector('#login-gate'),panel=document.querySelector('#dashboard-panel');
function showGate(message){gate.hidden=false;panel.hidden=true;gate.querySelector('p').textContent=message;}
async function load(user){
 try{
  const result=await apiFetch('/api/account/me');const profile=result.user;
  gate.hidden=true;panel.hidden=false;document.querySelector('#profile-name').textContent=profile.name||profile.email;
  document.querySelector('#welcome-name').textContent=profile.name?.split(' ')[0]||'there';
  document.querySelector('#role-label').textContent=profile.role;
  document.querySelector('#store-section').hidden=profile.role!=='distributor'&&profile.role!=='admin';
  document.querySelector('#supplier-section').hidden=profile.role!=='supplier'&&profile.role!=='admin';
  if(profile.role==='distributor'||profile.role==='admin'){
   const data=await apiFetch('/api/stores/mine');const list=document.querySelector('#store-list');list.replaceChildren();
   if(!data.stores.length){const p=document.createElement('p');p.className='muted';p.textContent='No store created yet. Create your first storefront below.';list.append(p);}
   data.stores.forEach(store=>{const row=document.createElement('div');row.className='list-row';const left=document.createElement('div');const name=document.createElement('strong');name.textContent=store.name;const meta=document.createElement('p');meta.textContent=store.status+' · '+store.slug+'.mzansidropshippers.co.za';left.append(name,meta);const link=document.createElement('a');link.className='button button-outline button-small';link.href='/store.html?store='+encodeURIComponent(store.slug);link.textContent='Preview';row.append(left,link);list.append(row);});
  }
 }catch(error){showGate(error.message||'Complete your account setup to continue.');}
}
document.querySelector('#create-store-form').addEventListener('submit',async event=>{event.preventDefault();const button=event.currentTarget.querySelector('button');button.disabled=true;try{const data=new FormData(event.currentTarget);const result=await apiFetch('/api/stores/create',{method:'POST',body:JSON.stringify({name:data.get('name'),slug:data.get('slug'),description:data.get('description')})});showToast('Your store has been created.','success');event.currentTarget.reset();const row=document.createElement('div');row.className='list-row';const left=document.createElement('div');const title=document.createElement('strong');title.textContent=result.store.name;const info=document.createElement('p');info.textContent=result.store.slug+'.mzansidropshippers.co.za · draft';left.append(title,info);const link=document.createElement('a');link.href='/store.html?store='+encodeURIComponent(result.store.slug);link.className='button button-outline button-small';link.textContent='Preview';row.append(left,link);document.querySelector('#store-list').append(row);}catch(error){showToast(error.message,'error');}finally{button.disabled=false;}});
document.querySelector('#product-form').addEventListener('submit',async event=>{event.preventDefault();const button=event.currentTarget.querySelector('button');button.disabled=true;try{const data=new FormData(event.currentTarget);await apiFetch('/api/catalog/products',{method:'POST',body:JSON.stringify({name:data.get('name'),sku:data.get('sku'),category:data.get('category'),description:data.get('description'),supplierPrice:Number(data.get('supplierPrice')),suggestedRetailPrice:Number(data.get('suggestedRetailPrice')),minRetailPrice:Number(data.get('minRetailPrice')),stock:Number(data.get('stock'))})});showToast('Product submitted for approval.','success');event.currentTarget.reset();}catch(error){showToast(error.message,'error');}finally{button.disabled=false;}});
document.querySelector('#sign-out').addEventListener('click',async()=>{if(auth)await signOut(auth);location.href='/';});
if(!ready||!auth)showGate('Firebase is not configured. Add your Firebase Web App settings in assets/js/config.js.');else onAuthStateChanged(auth,user=>user?load(user):showGate('Sign in or create an account to access your workspace.'));