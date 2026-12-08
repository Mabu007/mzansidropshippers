import {db} from '../_lib/firebase-admin.js';
import {requireUser,requireRole} from '../_lib/auth.js';
import {send,methodNotAllowed} from '../_lib/http.js';
export default async function handler(req,res){
 if(req.method!=='GET')return methodNotAllowed(res,['GET']);
 try{
  const user=await requireUser(req);requireRole(user,['distributor','admin']);
  const snap=await db.collection('stores').where('ownerUid','==',user.uid).get();
  return send(res,200,{stores:snap.docs.map(doc=>{const d=doc.data();return{
   id:doc.id,name:d.name,slug:d.slug,status:d.status,
   customDomain:d.customDomain||null,domainStatus:d.domainStatus||'not_connected'
  };})});
 }catch(e){return send(res,e.statusCode||500,{error:e.message});}
}
