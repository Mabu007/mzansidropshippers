import {db,adminAuth} from '../_lib/firebase-admin.js';
import {send,methodNotAllowed,cleanText} from '../_lib/http.js';
function hostname(req){return String(req.headers['x-forwarded-host']||req.headers.host||'').split(',')[0].trim().split(':')[0].toLowerCase().replace(/\\.$/,'');}
async function mayPreviewDraft(req,store){const token=(req.headers.authorization||'').match(/^Bearer\\s+(.+)$/i)?.[1];if(!token)return false;try{const user=await adminAuth.verifyIdToken(token,true);return user.uid===store.ownerUid;}catch{return false;}}
export default async function handler(req,res){
 if(req.method!=='GET')return methodNotAllowed(res,['GET']);
 try{
  const root=(process.env.PLATFORM_ROOT_DOMAIN||'mzansidropshippers.co.za').toLowerCase();const slug=cleanText(req.query?.slug,40).toLowerCase();const host=hostname(req);let storeDoc=null;
  if(slug){const snap=await db.collection('stores').where('slug','==',slug).limit(1).get();if(!snap.empty)storeDoc=snap.docs[0];}
  else{
   const prefix=host.endsWith('.'+root)?host.slice(0,-(root.length+1)):'';const isSub=prefix&&!['www','app','admin','api'].includes(prefix)&&!prefix.includes('.');
   if(isSub){const snap=await db.collection('stores').where('slug','==',prefix).limit(1).get();if(!snap.empty)storeDoc=snap.docs[0];}
   else{const domain=await db.collection('storeDomains').where('hostname','==',host).where('status','==','active').limit(1).get();if(!domain.empty){const found=await db.collection('stores').doc(domain.docs[0].data().storeId).get();if(found.exists)storeDoc=found;}}
  }
  if(!storeDoc)return send(res,404,{error:'Store not found or domain is not connected.'});const store=storeDoc.data();
  if(store.status!=='active'&&!(slug&&await mayPreviewDraft(req,store)))return send(res,404,{error:'This store is not published yet.'});
  const links=await db.collection('storeProducts').where('storeId','==',storeDoc.id).where('isActive','==',true).get();const products=[];
  for(const linkDoc of links.docs){const link=linkDoc.data();const productDoc=await db.collection('products').doc(link.productId).get();if(!productDoc.exists)continue;const p=productDoc.data();if(p.status!=='approved'||p.isActive!==true)continue;products.push({productId:link.productId,name:p.name,storeTitle:link.storeTitle||p.name,description:link.storeDescription||p.description,category:p.category||'',images:p.images||[],retailPrice:link.retailPrice,inStock:Number(p.stock)>0});}
  return send(res,200,{store:{id:storeDoc.id,name:store.name,slug:store.slug,description:store.description||'',logoUrl:store.logoUrl||'',primaryColor:store.primaryColor||'#17644c'},products});
 }catch(error){console.error('Store resolve error',error);return send(res,500,{error:'Could not load this store.'});}
}