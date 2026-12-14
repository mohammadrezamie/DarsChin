import crypto from 'node:crypto';
import type {Request,Response} from 'express';
import type {User} from '../../src/types';
import {db} from '../db/database';
import {saveVisibleMutation} from '../db/persist-mutation';
import {staffAccessBlocked} from './staff-access';
import {isRootOwner,refreshBearerIdentity} from '../middleware/auth';
export type RefreshSession={digest:string;userId:string;sessionVersion:number;expiresAt:number};
const COOKIE='vahedchi_refresh';
const AGE=365*86400000;
const RENEW_AFTER=30*86400000;
const digest=(token:string)=>crypto.createHash('sha256').update(token).digest('hex');
const cookieOptions=()=>({httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict' as const,path:'/api/auth'});
function readCookie(req:Request){
 const matches=(req.headers.cookie||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(COOKIE+'='));
 if(matches.length!==1)return '';
 const token=matches[0].slice(COOKIE.length+1);
 return /^[A-Za-z0-9_-]{43}$/.test(token)?token:'';
}
export function clearRefreshCookie(res:Response){res.clearCookie(COOKIE,cookieOptions());}
function valid(user:User|undefined,session:RefreshSession):user is User{
 return !!user&&!user.deactivatedAt&&!staffAccessBlocked(user)&&(user.sessionVersion??0)===session.sessionVersion&&session.expiresAt>Date.now()&&
  (process.env.DARSCHYN_ACCESS_MODE!=='owner_only'||isRootOwner(user));
}
/** Resolve an existing credential without rotating it or granting a token.
 * The caller must independently verify a matching signed logout identity. */
export function matchingLogoutRefreshUser(req:Request,identity:{id:string;sessionVersion:number}):User|undefined{
 const raw=readCookie(req);if(!raw)return;
 const session=db.data.refreshSessions?.find(s=>s.digest===digest(raw));
 if(!session||session.userId!==identity.id||session.sessionVersion!==identity.sessionVersion)return;
 const user=db.users.find(u=>u.id===identity.id);
 if(valid(user,session))return user;
}

/** Remove only the affected account's refresh rows as part of the caller's
 * synchronous credential/version mutation. Caller owns persistence/rollback. */
export function removeAccountRefreshSessions(userId:string):void{
 if(db.data.refreshSessions)db.data.refreshSessions=db.data.refreshSessions.filter(row=>row.userId!==userId);
}

/** Atomic rotating server-side refresh credential; the raw cookie is never persisted. */
export function issueRefreshSession(req:Request,res:Response,user:User){
 const old=db.data.refreshSessions,now=Date.now(),raw=crypto.randomBytes(32).toString('base64url'),oldDigest=digest(readCookie(req));
 const existing=(old||[]).filter(s=>s.expiresAt>now&&s.digest!==oldDigest&&db.users.some(u=>u.id===s.userId&&(u.sessionVersion??0)===s.sessionVersion&&!u.deactivatedAt));
 const mine=existing.filter(s=>s.userId===user.id).sort((a,b)=>b.expiresAt-a.expiresAt).slice(0,9);
 db.data.refreshSessions=[...existing.filter(s=>s.userId!==user.id),...mine,{digest:digest(raw),userId:user.id,sessionVersion:user.sessionVersion??0,expiresAt:now+AGE}];
 if(saveVisibleMutation(()=>{db.data.refreshSessions=old;})!=='committed')return false;
 res.cookie(COOKIE,raw,{...cookieOptions(),maxAge:AGE});
 return true;
}
export function rotateRefreshSession(req:Request,res:Response):{user?:User;unavailable?:true}{
 const raw=readCookie(req);if(!raw)return {};
 const session=db.data.refreshSessions?.find(s=>s.digest===digest(raw));
 if(!session)return {};
 // Browsers send their stored bearer even when expired. Refuse a different
 // account or session version rather than silently switching identities.
 // Preserve the established cookie-only refresh contract for other callers.
 if(req.headers.authorization!==undefined){
  const binding=refreshBearerIdentity(req);
  if(!binding||binding.id!==session.userId||binding.sessionVersion!==session.sessionVersion)return {};
 }
 const user=db.users.find(u=>u.id===session.userId);
 if(!valid(user,session)){clearRefreshCookie(res);return {};}
 if(!issueRefreshSession(req,res,user))return {unavailable:true};
 return {user};
}

/** Keep active browsers within the rolling cookie window without granting a
 * persistent credential to a caller presenting only a bearer token. */
export function renewRefreshIfDue(req:Request,res:Response,user:User){
 const raw=readCookie(req);if(!raw)return;
 const existing=db.data.refreshSessions?.find(s=>s.digest===digest(raw)&&s.userId===user.id);
 if(existing&&valid(user,existing)&&existing.expiresAt-Date.now()<AGE-RENEW_AFTER)issueRefreshSession(req,res,user);
}
