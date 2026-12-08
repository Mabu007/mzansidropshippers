import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
function getApp(){
 if(getApps().length)return getApps()[0];
 const raw=process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
 if(!raw)throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is not configured.');
 let account;try{account=JSON.parse(raw);}catch{throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON must be valid JSON.');}
 return initializeApp({credential:cert(account)});
}
const app=getApp();
export const adminAuth=getAuth(app);
export const db=getFirestore(app);
export {FieldValue};