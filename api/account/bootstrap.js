import {db,adminAuth,FieldValue} from '../_lib/firebase-admin.js';
import {readJson,cleanText,send,methodNotAllowed} from '../_lib/http.js';
export default async function handler(req,res){
 if(req.method!=='POST')return methodNotAllowed(res,['POST']);
 try{
  const token=(req.headers.authorization||'').match(/^Bearer\\s+(.+)$/i)?.[1];if(!token)return send(res,401,{error:'Sign in is required.'});
  const decoded=await adminAuth.verifyIdToken(token,true);const body=readJson(req);const role=cleanText(body.role,30);
  if(!['supplier','distributor','customer'].includes(role))return send(res,400,{error:'Choose a valid account type.'});
  const ref=db.collection('users').doc(decoded.uid);const existing=await ref.get();
  if(existing.exists)return send(res,200,{user:{uid:decoded.uid,role:existing.data().role}});
  const name=cleanText(body.name,100);if(!name)return send(res,400,{error:'Enter your name.'});
  await ref.create({uid:decoded.uid,email:decoded.email||'',name,role,status:'active',createdAt:FieldValue.serverTimestamp(),updatedAt:FieldValue.serverTimestamp()});
  if(role==='supplier')await db.collection('supplierApplications').doc(decoded.uid).create({ownerUid:decoded.uid,businessName:cleanText(body.businessName,120),email:decoded.email||'',status:'pending_review',createdAt:FieldValue.serverTimestamp()});
  return send(res,201,{user:{uid:decoded.uid,role,status:'active'}});
 }catch(error){return send(res,error.statusCode||500,{error:error.message||'Account setup failed.'});}
}