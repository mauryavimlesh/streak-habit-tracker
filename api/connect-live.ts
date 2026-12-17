import { getAdminAuth } from './firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';
import { getDatabaseWithUrl } from 'firebase-admin/database';
import { getApp } from 'firebase-admin/app';
import type { IncomingMessage, ServerResponse } from 'node:http';

// No client may grant membership. Select the named STREAK database, never (default).
export default async function handler(req:IncomingMessage,res:ServerResponse){
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('Content-Type','application/json');
  function reply(status:number,data:object={}){
    res.statusCode=status;
    res.end(JSON.stringify(data));
  }
  if(req.method!=='POST')return reply(405);
  const url=process.env.STREAK_RTDB_URL;
  if(!url)return reply(200,{mode:'firestore'});
  if(!/^https:\/\/gen-lang-client-0220339798-default-rtdb\.asia-southeast1\.firebasedatabase\.app\/?$/.test(url)||!process.env.FIREBASE_SERVICE_ACCOUNT)return reply(503);
  const group=new URL(req.url||'/','https://local.invalid').searchParams.get('group')||'';
  if(!/^[A-Za-z0-9_-]{1,64}$/.test(group))return reply(400);
  const token=req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
  if(!token)return reply(401);
  const session=await getAdminAuth().verifyIdToken(token).catch(()=>null);
  if(!session||session.firebase.sign_in_provider==='anonymous'||!/^[a-zA-Z0-9_-]{1,128}$/.test(session.uid))return reply(403);
  try{
    const uid=session.uid;
    const db=getFirestore(getApp(),'ai-studio-streak-3f2772fc-2e01-4e9a-bb6c-f835e0775244');
    const doc=db.doc('connectGroups/'+group);
    const snapshot=await doc.get();
    const g=snapshot.data();
    if(!Array.isArray(g?.members)||!g.members.includes(uid))return reply(403);
    const [profile,admins]=await Promise.all([db.doc('users/'+uid).get(),doc.collection('admins').get()]);
    const handle=profile.get('userNameNormalized');
    if(!/^[a-z0-9_]{3,20}$/.test(handle)||typeof handle!=='string')return reply(403);
    const roles=new Set(admins.docs.map(d=>d.id));
    const acl=getDatabaseWithUrl(url).ref('access/'+group);
    const revision=snapshot.updateTime!.toMillis();
    const granted=await acl.transaction(old=>{
      if(old?.revision>revision)return;
      const members:Record<string,unknown>=Object.create(null);
      for(const id of g.members){
        if(!/^[A-Za-z0-9_-]{1,128}$/.test(id))continue;
        const prior=old?.members?.[id];
        if(id!==uid&&!(prior?.until>Date.now()))continue;
        members[id]={handle:id===uid?handle:prior.handle,until:id===uid?Date.now()+300000:prior.until,
          host:id===g.host,manager:id===g.host||roles.has(id)};
      }
      return {revision,members};
    });
    if(!granted.committed)return reply(409);
    return reply(200,{mode:'realtime',url});
  }catch{return reply(503)}
}
