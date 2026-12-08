import {domainToASCII} from 'node:url';
import {isIP} from 'node:net';
import {db,FieldValue} from '../_lib/firebase-admin.js';
import {requireUser,requireRole} from '../_lib/auth.js';
import {vercelRequest,projectPath,configPath,addProjectDomainPath} from '../_lib/vercel.js';
import {readJson,cleanText,send,methodNotAllowed} from '../_lib/http.js';
function normaliseDomain(value){
 const raw=cleanText(value,253).toLowerCase().replace(/\.$/,'');
 if(!raw||raw.includes('/')||raw.includes(':')||raw.includes('@'))return '';
 const ascii=domainToASCII(raw);
 if(!ascii||ascii.length>253||isIP(ascii))return '';
 const labels=ascii.split('.');
 if(labels.length<2||labels.some(label=>!label||label.length>63||!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)))return '';
 return ascii;
}
export default async function handler(req,res){
 if(req.method!=='POST')return methodNotAllowed(res,['POST']);
 try{
  const user=await requireUser(req);requireRole(user,['distributor','admin']);
  const body=readJson(req),storeId=cleanText(body.storeId,100),hostname=normaliseDomain(body.hostname);
  if(!hostname)return send(res,400,{error:'Enter a valid domain hostname, such as shop.example.co.za. Do not include https:// or a path.'});
  const root=(process.env.PLATFORM_ROOT_DOMAIN||'mzansidropshippers.co.za').toLowerCase();
  if(hostname===root||hostname.endsWith('.'+root))return send(res,400,{error:'Use a domain you own, not a MzansiDropshippers platform hostname.'});
  const storeRef=db.collection('stores').doc(storeId),storeSnap=await storeRef.get();
  if(!storeSnap.exists)return send(res,404,{error:'Store not found.'});
  const store=storeSnap.data();
  if(user.role!=='admin'&&store.ownerUid!==user.uid)return send(res,403,{error:'You do not own this store.'});
  if(store.customDomain&&store.customDomain!==hostname)return send(res,409,{error:'Disconnect your current custom domain before connecting another one.'});
  const domainRef=db.collection('storeDomains').doc(hostname),domainSnap=await domainRef.get();
  if(domainSnap.exists&&domainSnap.data().storeId!==storeId)return send(res,409,{error:'This domain is already assigned to another store.'});
  let attached;
  try{
   attached=await vercelRequest(addProjectDomainPath(),{method:'POST',body:JSON.stringify({name:hostname})});
  }catch(error){
   if(error.statusCode!==400)throw error;
   attached=await vercelRequest(projectPath(hostname),{method:'GET'});
  }
  const config=await vercelRequest(configPath(hostname),{method:'GET'});
  const verified=attached.verified===true||attached.domain?.verified===true;
  const verification=attached.verification||attached.domain?.verification||[];
  const status=verified?'active':'pending_verification';
  await domainRef.set({
   hostname,storeId,ownerUid:store.ownerUid,status,vercelVerified:verified,
   verification,configuredBy:config.configuredBy||null,
   recommendedCNAME:config.recommendedCNAME||[],recommendedIPv4:config.recommendedIPv4||[],
   createdAt:domainSnap.exists?domainSnap.data().createdAt:FieldValue.serverTimestamp(),
   updatedAt:FieldValue.serverTimestamp()
  },{merge:true});
  await storeRef.update({customDomain:hostname,domainStatus:status,updatedAt:FieldValue.serverTimestamp()});
  return send(res,200,{hostname,status,verified,verification,
   recommendedCNAME:config.recommendedCNAME||[],recommendedIPv4:config.recommendedIPv4||[],
   configuredBy:config.configuredBy||null,misconfigured:config.misconfigured??null,
   message:verified?'Domain is connected.':'Add the supplied DNS verification and routing records, then click Verify domain.'});
 }catch(error){console.error('Connect domain failed:',error);return send(res,error.statusCode||500,{error:error.message||'Could not connect this domain.'});}
}
