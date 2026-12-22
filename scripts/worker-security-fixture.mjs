// Synthetic adapters for automated tests only; never imported by frontend/Worker.
export const securityEnv={TURNSTILE_SECRET_KEY:'synthetic-turnstile-secret',INQUIRY_RATE_LIMITER:{limit:async()=>({success:true})},INQUIRY_LOCATION_LIMITER:{limit:async()=>({success:true})},PUBLIC_GET_RATE_LIMITER:{limit:async()=>({success:true})}};
export const securityHeaders={'CF-Connecting-IP':'203.0.113.10'};
export const securityToken={turnstileToken:'synthetic-turnstile-token'};
export const turnstileSuccess=()=>Response.json({success:true,hostname:'marijanacreator.github.io',action:'car30_inquiry',challenge_ts:new Date(Date.now()).toISOString()});
