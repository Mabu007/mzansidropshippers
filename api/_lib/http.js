export function send(res,status,payload){return res.status(status).json(payload);}
export function methodNotAllowed(res,allowed){res.setHeader('Allow',allowed.join(', '));return send(res,405,{error:'Method not allowed.'});}
export function readJson(req){if(req.body&&typeof req.body==='object')return req.body;if(typeof req.body==='string'){try{return JSON.parse(req.body);}catch{return {};}}return {};}
export function cleanText(value,max=500){return String(value??'').trim().replace(/[\\u0000-\\u001F\\u007F]/g,'').slice(0,max);}
export function numberValue(value,label,min=0){const n=Number(value);if(!Number.isFinite(n)||n<min)throw new Error(label+' is invalid.');return Math.round(n*100)/100;}