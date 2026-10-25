import { env } from 'cloudflare:workers';
export async function GET(){
 const iceServers:any[]=[{urls:'stun:stun.l.google.com:19302'}];
 const config=env as any;
 if(config.TURN_URL && config.TURN_SECRET){
 const username=`${Math.floor(Date.now()/1000)+3600}:elo`;
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(config.TURN_SECRET),{name:'HMAC',hash:'SHA-1'},false,['sign']);
 const signed=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(username));
 const credential=btoa(String.fromCharCode(...new Uint8Array(signed)));
 iceServers.push({urls:config.TURN_URL.split(','),username,credential});
 }
 return Response.json({iceServers},{headers:{'Cache-Control':'no-store'}});
}
