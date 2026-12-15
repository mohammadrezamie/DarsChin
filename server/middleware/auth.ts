// ============================================================================
// DARSCHYN (درس‌چین) - Authentication Middleware
// ============================================================================

import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { User, UserRole } from '../../src/types';
import {staffAccessBlocked} from '../auth/staff-access';
import { db } from '../db/database';

if (!process.env.JWT_SECRET) {
  throw new Error('FATAL: JWT_SECRET environment variable is required.');
}
const JWT_SECRET = process.env.JWT_SECRET;

export interface AuthenticatedRequest extends Request {
  user?: User;
}

export function generateToken(user: Partial<User>): string {
  const persisted = db.users.find(row => row.id === user.id);
  const identity = persisted || user;
  if(staffAccessBlocked(identity))throw new Error('Unapproved staff account cannot receive a session');
  const roles = Array.isArray(identity.roles) ? identity.roles : [identity.roles || 'student'];
  const version = identity.sessionVersion ?? 0;
  if (!Number.isSafeInteger(version) || version < 0) {
    throw new Error('Invalid persisted user session version');
  }
  return jwt.sign(
    { id: identity.id, mobile: identity.mobile, roles, permissions: identity.permissions || [], name: identity.name, sv: version },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

/** Signed identity binding for refresh-cookie operations only. Expiry is
 * intentionally ignored for the comparison, never for ordinary API access.
 * The independently valid refresh credential remains mandatory. */
export function refreshBearerIdentity(req: Request): {id:string;sessionVersion:number;expiresAt:number}|null {
  const match=/^Bearer ([^\s]+)$/.exec(req.headers.authorization||'');
  if(!match)return null;
  try {
    const claims=jwt.verify(match[1],JWT_SECRET,{algorithms:['HS256'],ignoreExpiration:true});
    if(typeof claims==='string'||typeof claims.id!=='string'||!claims.id||
       typeof claims.exp!=='number'||!Number.isSafeInteger(claims.exp)||
       !Number.isSafeInteger(claims.sv)||claims.sv<0)return null;
    return {id:claims.id,sessionVersion:claims.sv,expiresAt:claims.exp};
  }catch{return null;}
}

/** Explicit logout may use an expired binding, but not a bearer alone. */
export function expiredLogoutIdentity(req: Request): {id:string;sessionVersion:number}|null {
  const identity=refreshBearerIdentity(req);
  return identity&&identity.expiresAt<=Math.floor(Date.now()/1000)?identity:null;
}

function authenticateInternal(req: AuthenticatedRequest, res: Response, next: NextFunction,allowSetup=false) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, error: 'احراز هویت انجام نشده است.' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { id: string; sv?: unknown; roles?: UserRole[], permissions?: string[] };
    const user = db.users.find((u) => u.id === decoded.id);
    if (!user) {
      return res.status(401).json({ success: false, error: 'کاربر یافت نشد.' });
    }
    if (user.deactivatedAt || staffAccessBlocked(user)) {
      return res.status(403).json({ success: false, error: 'حساب کاربری شما غیرفعال شده است.' });
    }
    // Legacy JWTs have no sv claim: honor them only until the account's first
    // password change. After that, even a stolen unexpired JWT is invalid.
    const version = user.sessionVersion ?? 0;
    if (!Number.isSafeInteger(version) || version < 0 ||
        (decoded.sv !== undefined && (typeof decoded.sv !== 'number' || !Number.isSafeInteger(decoded.sv) || decoded.sv < 0)) ||
        (decoded.sv ?? 0) !== version) {
      return res.status(401).json({ success: false, error: 'نشست قبلی شما منقضی شده است؛ دوباره وارد شوید.' });
    }

    if (!Array.isArray(user.roles)) {
      user.roles = user.roles ? [(user.roles as any)] : ['student'];
    }

    

    if(user.mustChangePassword&&!allowSetup)return res.status(403).json({success:false,error:'ابتدا رمز عبور موقت را تغییر دهید.',code:'PASSWORD_SETUP_REQUIRED'});
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, error: 'توکن ورود منقضی شده یا نامعتبر است.' });
  }
}


/**
 * A persisted role label alone must never grant owner powers.
 * Only the reserved bootstrap identity bound to the configured owner mobile
 * can use the root bypass, including when old databases contain stale roles.
 */
export function isRootOwner(user: User | undefined): boolean {
  const configuredMobile = process.env.ROOT_OWNER_MOBILE;
  return Boolean(
    configuredMobile &&
    user?.id === 'usr-super' &&
    user.mobile === configuredMobile &&
    Array.isArray(user.roles) &&
    user.roles.includes('super-admin')
  );
}

export function requirePermission(permission: string) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const permissions = req.user?.permissions || [];
    const roles = Array.isArray(req.user?.roles) ? req.user.roles : [];
    
    if (isRootOwner(req.user)) {
      return next(); // verified reserved root owner only
    }
    // Stale permission strings on a student must not grant admin access.
    if (!roles.includes('admin')) {
      return res.status(403).json({
        success: false,
        error: 'نقش مدیریت معتبر برای این عملیات وجود ندارد.',
      });
    }

    if (!permissions.includes(permission)) {
      return res.status(403).json({
        success: false,
        error: `دسترسی غیرمجاز. نیاز به سطح دسترسی: ${permission}`,
      });
    }
    next();
  };
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const roles = Array.isArray(req.user?.roles) ? req.user.roles : [];
  const permissions = req.user?.permissions || [];
  if (!isRootOwner(req.user) && (!roles.includes('admin') || !permissions.includes('admin.panel.access'))) {
    return res.status(403).json({
      success: false,
      error: 'دسترسی غیرمجاز. فقط مدیران سامانه مجاز به انجام این عملیات هستند.',
    });
  }
  next();
}


export function requireSuperAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!isRootOwner(req.user)) {
    return res.status(403).json({
      success: false,
      error: 'دسترسی غیرمجاز. این بخش فقط مختص مدیر ارشد سیستم می‌باشد.',
    });
  }
  next();
}

/** Dedicated staff accounts must not create or edit student records. */
export function requireStudent(req:AuthenticatedRequest,res:Response,next:NextFunction){
  if(!req.user?.roles?.includes('student')&&!isRootOwner(req.user))return res.status(403).json({success:false,error:'این بخش فقط برای حساب دانشجویی است.'});
  next();
}

export function authenticate(req:AuthenticatedRequest,res:Response,next:NextFunction){return authenticateInternal(req,res,next);}
/** Only explicit authentication self-service routes may accept a setup-only session. */
export function authenticatePasswordSetup(req:AuthenticatedRequest,res:Response,next:NextFunction){return authenticateInternal(req,res,next,true);}
