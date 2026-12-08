import {db,FieldValue} from '../_lib/firebase-admin.js';
import {requireUser,requireRole} from '../_lib/auth.js';
import {vercelRequest,projectPath} from '../_lib/vercel.js';
import {readJson,cleanText,send,methodNotAllowed} from '../_lib/http.js';
export default async function handler(req,res){
 if(req.method!=='POST')return methodNotAllowed(res,['POST']);
 try{
  const user=await requireUser(req);requireRole(user,['distributor','admin']);
  const body=readJson(req),storeId=cleanText(body.storeId,100),hostname=cleanText(body.hostname,253).toLowerCase();
  const storeRef=db.collection('stores').doc(storeId),store=await storeRef.get();
  if(!store.exists)return send(res,404,{error:'Store not found.'});
  if(user.role!=='admin'&&store.data().ownerUid!==user.uid)return send(res,403,{error:'You do not own this store.'});
  const domainRef=db.collection('storeDomains').doc(hostname),domain=await domainRef.get();
  if(!domain.exists||domain.data().storeId!==storeId)return send(res,404,{error:'This domain is not registered to this store.'});
  await vercelRequest(projectPath(hostname),{method:'DELETE'});
  await domainRef.update({status:'disconnected',vercelVerified:false,updatedAt:FieldValue.serverTimestamp()});
  await storeRef.update({customDomain:FieldValue.delete(),domainStatus:'not_connected',updatedAt:FieldValue.serverTimestamp()});
  return send(res,200,{message:'Custom domain disconnected.'});
 }catch(error){console.error('Remove domain failed:',error);return send(res,error.statusCode||500,{error:error.message||'Could not disconnect this domain.'});}
}
