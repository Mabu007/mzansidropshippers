function querySuffix(){
 const params=new URLSearchParams();
 if(process.env.VERCEL_TEAM_ID)params.set('teamId',process.env.VERCEL_TEAM_ID);
 return params.size?'?'+params.toString():'';
}
export async function vercelRequest(path,options={}){
 const token=process.env.VERCEL_ACCESS_TOKEN;
 if(!token||!process.env.VERCEL_PROJECT_ID)throw new Error('Vercel domain integration is not configured.');
 const suffix=querySuffix();
 const separator=path.includes('?')?'&':'?';
 const response=await fetch('https://api.vercel.com'+path+(suffix?separator+suffix.slice(1):''),{
  ...options,
  headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...(options.headers||{})}
 });
 const payload=await response.json().catch(()=>({}));
 if(!response.ok){
  const message=payload.error?.message||payload.message||('Vercel API returned '+response.status);
  throw Object.assign(new Error(message),{statusCode:response.status});
 }
 return payload;
}
export function addProjectDomainPath(){
 const project=encodeURIComponent(process.env.VERCEL_PROJECT_ID||'');
 return '/v10/projects/'+project+'/domains';
}
export function projectPath(domain=''){
 const project=encodeURIComponent(process.env.VERCEL_PROJECT_ID||'');
 return '/v9/projects/'+project+'/domains'+(domain?'/'+encodeURIComponent(domain):'');
}
export function configPath(domain){
 const params=new URLSearchParams({projectIdOrName:process.env.VERCEL_PROJECT_ID||''});
 return '/v6/domains/'+encodeURIComponent(domain)+'/config?'+params.toString();
}
