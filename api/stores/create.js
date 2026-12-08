import {db,FieldValue} from '../_lib/firebase-admin.js';
import {requireUser,requireRole} from '../_lib/auth.js';
import {readJson,cleanText,send,methodNotAllowed} from '../_lib/http.js';
export default async function handler(req,res){
 if(req.method!=='POST')return methodNotAllowed(res,['POST']);
 try{
  const user=await requireUser(req);requireRole(user,['distributor','admin']);const body=readJson(req);
  const name=cleanText(body.name,60),slug=cleanText(body.slug,40).toLowerCase(),description=cleanText(body.description,320);
  if(!name)return send(res,400,{error:'Store name is required.'});
  if(!/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(slug))return send(res,400,{error:'Use 3–40 lowercase letters, numbers or hyphens for the store URL.'});
  const duplicate=await db.collection('stores').where('slug','==',slug).limit(1).get();if(!duplicate.empty)return send(res,409,{error:'That store URL is already taken.'});
  const owned=await db.collection('stores').where('ownerUid','==',user.uid).limit(3).get();if(owned.size>=3&&user.role!=='admin')return send(res,409,{error:'A distributor can create up to three stores in the pilot.'});
  const ref=db.collection('stores').doc();
  await ref.create({id:ref.id,ownerUid:user.uid,distributorUid:user.uid,slug,name,description,logoUrl:'',primaryColor:'#17644c',status:'draft',domainStatus:'not_connected',customDomain:null,createdAt:FieldValue.serverTimestamp(),updatedAt:FieldValue.serverTimestamp()});
  return send(res,201,{store:{id:ref.id,name,slug,status:'draft'}});
 }catch(e){return send(res,e.statusCode||500,{error:e.message||'Could not create store.'});}
}