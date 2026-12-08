import {send,methodNotAllowed} from './_lib/http.js';
export default async function handler(req,res){
 if(req.method!=='GET')return methodNotAllowed(res,['GET']);
 return send(res,200,{name:'MzansiDropshippers API',status:'ok',configured:{
  firebaseAdmin:Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_JSON),
  r2:Boolean(process.env.R2_ACCOUNT_ID&&process.env.R2_ACCESS_KEY_ID&&process.env.R2_SECRET_ACCESS_KEY&&process.env.R2_BUCKET_NAME),
  payfast:Boolean(process.env.PAYFAST_MERCHANT_ID&&process.env.PAYFAST_MERCHANT_KEY&&process.env.PAYFAST_PASSPHRASE),
  resend:Boolean(process.env.RESEND_API_KEY)
 }});
}