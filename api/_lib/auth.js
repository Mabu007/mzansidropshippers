import {adminAuth,db} from './firebase-admin.js';
export async function requireUser(req){
 const token=(req.headers.authorization||'').match(/^Bearer\\s+(.+)$/i)?.[1];
 if(!token)throw Object.assign(new Error('Sign in is required.'),{statusCode:401});
 let decoded;try{decoded=await adminAuth.verifyIdToken(token,true);}catch{throw Object.assign(new Error('Your session is invalid or expired.'),{statusCode:401});}
 const snapshot=await db.collection('users').doc(decoded.uid).get();
 if(!snapshot.exists||snapshot.data().status!=='active')throw Object.assign(new Error('Your account profile is not active.'),{statusCode:403});
 return {uid:decoded.uid,email:decoded.email||'',...snapshot.data()};
}
export function requireRole(user,roles){if(!roles.includes(user.role))throw Object.assign(new Error('You do not have permission to perform this action.'),{statusCode:403});}