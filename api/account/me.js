import {requireUser} from '../_lib/auth.js';
import {send,methodNotAllowed} from '../_lib/http.js';
export default async function handler(req,res){
 if(req.method!=='GET')return methodNotAllowed(res,['GET']);
 try{const u=await requireUser(req);return send(res,200,{user:{uid:u.uid,email:u.email,name:u.name,role:u.role,status:u.status}});}
 catch(e){return send(res,e.statusCode||500,{error:e.message});}
}