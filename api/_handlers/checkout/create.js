import { createHash } from 'node:crypto';
import { db, FieldValue } from '../_lib/firebase-admin.js';
import { readJson, cleanText, send, methodNotAllowed } from '../_lib/http.js';
import { calculateDistribution, roundMoney } from '../_lib/pricing.js';

const orderFields = [
  'merchant_id', 'merchant_key', 'return_url', 'cancel_url', 'notify_url',
  'name_first', 'name_last', 'email_address', 'cell_number', 'm_payment_id',
  'amount', 'item_name', 'item_description', 'custom_str1', 'custom_str2'
];
function encode(value) {
  return encodeURIComponent(String(value)).replace(/%20/g, '+')
    .replace(/%[0-9a-f]{2}/gi, match => match.toUpperCase());
}
function sign(data) {
  const pairs = orderFields.filter(key => data[key] !== undefined && data[key] !== '')
    .map(key => key + '=' + encode(data[key]));
  if (process.env.PAYFAST_PASSPHRASE) pairs.push('passphrase=' + encode(process.env.PAYFAST_PASSPHRASE));
  return createHash('md5').update(pairs.join('&')).digest('hex');
}
export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
  try {
    const missing = ['PAYFAST_MERCHANT_ID','PAYFAST_MERCHANT_KEY','PAYFAST_PASSPHRASE','PUBLIC_APP_URL']
      .filter(key => !process.env[key]);
    if (missing.length) return send(res,503,{error:'Checkout is not configured. Missing: '+missing.join(', ')});

    const body=readJson(req),storeId=cleanText(body.storeId,100),buyer=body.buyer||{},address=body.deliveryAddress||{};
    const first=cleanText(buyer.firstName,60),last=cleanText(buyer.lastName,60);
    const email=cleanText(buyer.email,120).toLowerCase(),phone=cleanText(buyer.phone,20);
    if(!first||!last||!/^\S+@\S+\.\S+$/.test(email))return send(res,400,{error:'Enter the customer name and a valid email address.'});
    const requiredAddress=['addressLine1','suburb','city','province','postalCode'];
    if(requiredAddress.some(key=>!cleanText(address[key],120)))return send(res,400,{error:'Complete the delivery address, suburb, city, province and postal code.'});
    if(!Array.isArray(body.items)||!body.items.length||body.items.length>20)return send(res,400,{error:'Your basket is empty or contains too many items.'});

    const storeDoc=await db.collection('stores').doc(storeId).get();
    if(!storeDoc.exists||storeDoc.data().status!=='active')return send(res,404,{error:'This store is not available for checkout.'});
    const store=storeDoc.data(),lines=[],supplierIds=new Set();let total=0;
    for(const entry of body.items){
      const productId=cleanText(entry.productId,100),quantity=Number(entry.quantity);
      if(!Number.isInteger(quantity)||quantity<1||quantity>20)return send(res,400,{error:'Invalid product quantity.'});
      const [linkDoc,productDoc]=await Promise.all([
        db.collection('storeProducts').doc(storeId+'_'+productId).get(),
        db.collection('products').doc(productId).get()
      ]);
      if(!linkDoc.exists||!productDoc.exists)return send(res,409,{error:'A basket item is no longer available.'});
      const link=linkDoc.data(),product=productDoc.data();
      if(!link.isActive||product.status!=='approved'||product.isActive!==true)return send(res,409,{error:product.name+' is not available.'});
      if(Number(product.stock)<quantity)return send(res,409,{error:'Not enough stock for '+product.name+'.'});
      const supplierPrice=Number(product.supplierPrice),selling=Number(link.retailPrice);
      const rule=product.commissionRule||{type:'fixed',amount:0},commissionValue=Number(rule.amount||0);
      const earnings=rule.type==='percent'?Math.round(selling*commissionValue)/100:commissionValue;
      if(!Number.isFinite(selling)||selling<Number(product.minRetailPrice||supplierPrice)||earnings<0||supplierPrice+earnings>selling)
        return send(res,409,{error:'Current pricing or commission settings make '+product.name+' unavailable.'});
      supplierIds.add(product.supplierId);
      const lineTotal=Math.round(selling*quantity*100)/100;total+=lineTotal;
      lines.push({productId,supplierId:product.supplierId,quantity,productName:product.name,unitSellingPrice:selling,
        supplierUnitPrice:supplierPrice,distributorUnitEarning:earnings,
        platformUnitGross:Math.round((selling-supplierPrice-earnings)*100)/100,lineTotal});
    }
    if(supplierIds.size!==1)return send(res,409,{error:'For the pilot, check out products from one supplier at a time.'});
    total=roundMoney(total);
    const orderRef=db.collection('orders').doc(),paymentRef=db.collection('payments').doc();
    const paymentId='MZ-'+orderRef.id.slice(0,18).toUpperCase();
    await orderRef.create({
      id:orderRef.id,paymentId,storeId,storeSlug:store.slug,distributorUid:store.ownerUid,
      supplierId:[...supplierIds][0],customerUid:null,
      customer:{firstName:first,lastName:last,email,phone},
      deliveryAddress:{
        addressLine1:cleanText(address.addressLine1,120),addressLine2:cleanText(address.addressLine2,120),
        suburb:cleanText(address.suburb,80),city:cleanText(address.city,80),
        province:cleanText(address.province,60),postalCode:cleanText(address.postalCode,10),country:'South Africa'
      },
      items:lines,currency:'ZAR',subtotal:total,deliveryFee:0,total,status:'awaiting_payment',
      paymentStatus:'pending',createdAt:FieldValue.serverTimestamp(),updatedAt:FieldValue.serverTimestamp()
    });
    await paymentRef.create({orderId:orderRef.id,paymentId,provider:'payfast',status:'initiated',amount:total,currency:'ZAR',createdAt:FieldValue.serverTimestamp()});

    const base=process.env.PUBLIC_APP_URL.replace(/\/$/,'');
    const fields={
      merchant_id:process.env.PAYFAST_MERCHANT_ID,merchant_key:process.env.PAYFAST_MERCHANT_KEY,
      return_url:base+'/order-return.html?status=success&order='+orderRef.id,
      cancel_url:base+'/order-return.html?status=cancel&order='+orderRef.id,
      notify_url:base+'/api/payfast/notify',name_first:first,name_last:last,email_address:email,
      cell_number:phone,m_payment_id:paymentId,amount:total.toFixed(2),
      item_name:'MzansiDropshippers order '+orderRef.id.slice(0,10),
      item_description:'Products from '+store.name,custom_str1:orderRef.id,custom_str2:storeId
    };
    fields.signature=sign(fields);
    return send(res,201,{orderId:orderRef.id,paymentUrl:process.env.PAYFAST_SANDBOX==='false'
      ?'https://www.payfast.co.za/eng/process':'https://sandbox.payfast.co.za/eng/process',fields});
  }catch(error){console.error('Checkout create failed:',error);return send(res,error.statusCode||500,{error:error.message||'Could not start checkout.'});}
}
