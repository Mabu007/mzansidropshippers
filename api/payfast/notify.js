import {createHash,timingSafeEqual} from 'node:crypto';
import {resolve4} from 'node:dns/promises';
import {db,FieldValue} from '../_lib/firebase-admin.js';
import {send,methodNotAllowed} from '../_lib/http.js';
import {sendOrderEmails} from '../_lib/email.js';
function enc(v){return encodeURIComponent(String(v)).replace(/%20/g,'+').replace(/%[0-9a-f]{2}/gi,m=>m.toUpperCase());}
function objectBody(body){if(typeof body==='string')return Object.fromEntries(new URLSearchParams(body));return body&&typeof body==='object'?body:{};}
function validSignature(data){const parts=Object.entries(data).filter(([key])=>key!=='signature').map(([key,value])=>key+'='+enc(value));if(process.env.PAYFAST_PASSPHRASE)parts.push('passphrase='+enc(process.env.PAYFAST_PASSPHRASE));const expected=createHash('md5').update(parts.join('&')).digest('hex'),given=String(data.signature||'').toLowerCase();return /^[a-f0-9]{32}$/.test(given)&&timingSafeEqual(Buffer.from(expected),Buffer.from(given));}
async function validIp(req){const ip=String(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'').split(',')[0].trim().replace(/^::ffff:/,'');if(!ip)return false;const hosts=process.env.PAYFAST_SANDBOX==='false'?['www.payfast.co.za','w1w.payfast.co.za','w2w.payfast.co.za']:['sandbox.payfast.co.za','www.payfast.co.za','w1w.payfast.co.za','w2w.payfast.co.za'];const records=await Promise.all(hosts.map(h=>resolve4(h).catch(()=>[])));return new Set(records.flat()).has(ip);}
export default async function handler(req,res){
 if(req.method!=='POST')return methodNotAllowed(res,['POST']);
 try{
  const data=objectBody(req.body);for(const key of ['m_payment_id','pf_payment_id','payment_status','amount_gross','merchant_id','signature'])if(!data[key])return send(res,400,{error:'Incomplete payment notification.'});
  if(!validSignature(data))return send(res,400,{error:'Invalid PayFast signature.'});if(String(data.merchant_id)!==String(process.env.PAYFAST_MERCHANT_ID))return send(res,400,{error:'Merchant mismatch.'});if(!(await validIp(req)))return send(res,403,{error:'Untrusted payment notification source.'});
  const found=await db.collection('orders').where('paymentId','==',String(data.m_payment_id)).limit(1).get();if(found.empty)return send(res,404,{error:'Order not found.'});const orderRef=found.docs[0].ref,order=found.docs[0].data();const amount=Number(data.amount_gross);if(!Number.isFinite(amount)||Math.abs(amount-Number(order.total))>0.01)return send(res,400,{error:'Payment amount does not match the order.'});
  const host=process.env.PAYFAST_SANDBOX==='false'?'https://www.payfast.co.za':'https://sandbox.payfast.co.za';const validateBody=new URLSearchParams(Object.entries(data).filter(([k])=>k!=='signature').map(([k,v])=>[k,String(v)]));const validation=await fetch(host+'/eng/query/validate',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:validateBody.toString()});if(!validation.ok||(await validation.text()).trim()!=='VALID')return send(res,400,{error:'PayFast server validation failed.'});
  const paymentSnap=await db.collection('payments').where('paymentId','==',String(data.m_payment_id)).limit(1).get();if(paymentSnap.empty)return send(res,404,{error:'Payment record not found.'});const paymentRef=paymentSnap.docs[0].ref;
  if(paymentSnap.docs[0].data().status==='paid')return send(res,200,{received:true,duplicate:true});
  if(String(data.payment_status).toUpperCase()!=='COMPLETE'){await paymentRef.update({status:String(data.payment_status).toLowerCase(),providerPaymentId:String(data.pf_payment_id),updatedAt:FieldValue.serverTimestamp()});return send(res,200,{received:true});}
  const supplierDoc=await db.collection('suppliers').doc(order.supplierId).get();const supplierUid=supplierDoc.exists?supplierDoc.data().ownerUid:null;
  let newlyPaid=false;
  await db.runTransaction(async tx=>{
   newlyPaid=false;
   const p=await tx.get(paymentRef);const o=await tx.get(orderRef);if(!p.exists||!o.exists)throw new Error('Payment or order record is missing.');if(p.data().status==='paid')return;
   newlyPaid=true;
   const productRefs=order.items.map(item=>db.collection('products').doc(item.productId));const productSnaps=[];for(const ref of productRefs)productSnaps.push(await tx.get(ref));
   let inventoryIssue=false;
   productSnaps.forEach((snap,i)=>{const quantity=order.items[i].quantity;if(!snap.exists||Number(snap.data().stock)<quantity){inventoryIssue=true;return;}tx.update(productRefs[i],{stock:FieldValue.increment(-quantity),updatedAt:FieldValue.serverTimestamp()});});
   tx.update(orderRef,{status:inventoryIssue?'paid_inventory_review':'awaiting_supplier_acceptance',paymentStatus:'paid',paidAt:FieldValue.serverTimestamp(),inventoryIssue,updatedAt:FieldValue.serverTimestamp()});
   tx.update(paymentRef,{status:'paid',providerPaymentId:String(data.pf_payment_id),updatedAt:FieldValue.serverTimestamp()});
   for(const item of order.items){const id=orderRef.id+'_'+item.productId;tx.set(db.collection('commissionLedger').doc(id),{orderId:orderRef.id,storeId:order.storeId,distributorUid:order.distributorUid,supplierId:item.supplierId,productId:item.productId,quantity:item.quantity,amount:Math.round(item.distributorUnitEarning*item.quantity*100)/100,currency:'ZAR',status:inventoryIssue?'held_inventory_review':'pending_fulfilment',createdAt:FieldValue.serverTimestamp()});}
   tx.set(db.collection('supplierFulfilments').doc(orderRef.id+'_'+order.supplierId),{orderId:orderRef.id,supplierId:order.supplierId,supplierUid,distributorUid:order.distributorUid,status:inventoryIssue?'inventory_review':'awaiting_acceptance',items:order.items,createdAt:FieldValue.serverTimestamp(),updatedAt:FieldValue.serverTimestamp()});
  });
  if(newlyPaid)await sendOrderEmails({orderId:orderRef.id,order,supplierEmail:supplierDoc.exists?supplierDoc.data().email:null}).catch(error=>console.error('Order email notification failed:',error));
  return send(res,200,{received:true});
 }catch(e){console.error('PayFast ITN error:',e);return send(res,500,{error:'Payment notification could not be processed.'});}
}