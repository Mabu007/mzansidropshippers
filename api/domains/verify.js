import {db,FieldValue} from '../_lib/firebase-admin.js';
import {requireUser,requireRole} from '../_lib/auth.js';
import {vercelRequest,projectPath,configPath} from '../_lib/vercel.js';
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
  const verifiedResult=await vercelRequest(projectPath(hostname)+'/verify',{method:'POST',body:'{}'});
  const latest=await vercelRequest(projectPath(hostname),{method:'GET'});
  const verified=verifiedResult.verified===true||latest.verified===true;
  const config=await vercelRequest(configPath(hostname),{method:'GET'});
  const status=verified?'active':'pending_verification';
  await domainRef.update({
   status,vercelVerified:verified,verification:latest.verification||verifiedResult.verification||[],
   configuredBy:config.configuredBy||null,recommendedCNAME:config.recommendedCNAME||[],
   recommendedIPv4:config.recommendedIPv4||[],updatedAt:FieldValue.serverTimestamp()
  });
  await storeRef.update({customDomain:verified?hostname:null,domainStatus:status,updatedAt:FieldValue.serverTimestamp()});
  return send(res,200,{hostname,status,verified,verification:latest.verification||verifiedResult.verification||[],
   recommendedCNAME:config.recommendedCNAME||[],recommendedIPv4:config.recommendedIPv4||[],
   configuredBy:config.configuredBy||null,misconfigured:config.misconfigured??null,
   message:verified?'Domain verified and activated.':'Domain is not verified yet. Check the DNS records and retry.'});
 }catch(error){console.error('Verify domain failed:',error);return send(res,error.statusCode||500,{error:error.message||'Could not verify this domain.'});}
}
