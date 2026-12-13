import { Router } from 'express';
import { db } from '../db/database';
import { authenticate, requireSuperAdmin } from '../middleware/auth';
import bcrypt from 'bcryptjs';
import { randomUUID,randomBytes } from 'node:crypto';
import { z } from 'zod';
import { User, UserRole } from '../../src/types';
import {staffAccessBlocked} from '../auth/staff-access';
import { normalizeIranianMobile } from '../auth/normalize-mobile';

export const adminManagementRouter = Router();

const mobileSchema = z.string().trim().min(1).max(32)
  .transform(normalizeIranianMobile)
  .pipe(z.string().regex(/^09\d{9}$/));
const managerNameSchema = z.string().trim().min(2).max(120)
  .refine(name => !/[\u0000-\u001F\u007F]/.test(name));
const managerPasswordSchema = z.string().min(10).max(128);
const managerPermissionsSchema = z.array(
  z.string().regex(/^[a-z][a-z0-9.-]{0,79}$/)
).max(100).refine(items => new Set(items).size === items.length);
const managerRolesSchema = z.array(z.enum(['student', 'admin']))
  .min(1).max(2).refine(items => new Set(items).size === items.length);
const newManagerSchema = z.object({
  name: managerNameSchema,
  mobile: mobileSchema,
  password: managerPasswordSchema,
  permissions: managerPermissionsSchema.optional(),
  roles: managerRolesSchema.optional(),
}).strict();
const updateManagerSchema = z.object({
  name: managerNameSchema.optional(),
  mobile: mobileSchema.optional(),
  password: z.union([z.literal(''), managerPasswordSchema]).optional(),
  permissions: managerPermissionsSchema.optional(),
  roles: managerRolesSchema.optional(),
}).strict().refine(data => Object.keys(data).length > 0);
const mobileInUse = (mobile: string, exceptUserId?: string) =>
  db.users.some(user => user.id !== exceptUserId && normalizeIranianMobile(user.mobile) === mobile);

// Restore every field including newly added optional credentials on disk failure.
function restoreIdentity(target: User, previous: User) {
  const mutable = target as unknown as Record<string, unknown>;
  for (const key of Object.keys(mutable)) {
    if (!(key in previous)) delete mutable[key];
  }
  Object.assign(target, previous);
}



// Explicit root decision, one atomic account transition and audit write.
const reviewSchema=z.discriminatedUnion('decision',[
  z.object({decision:z.literal('reject')}).strict(),
  z.object({decision:z.literal('approve'),access:z.enum(['panel','demand']),scope:z.object({
    campusId:z.string().min(1).max(120),degreeLevelId:z.string().min(1).max(120),majorId:z.string().min(1).max(120)
  }).strict().optional()}).strict(),
]);
adminManagementRouter.put('/:id/access-request',authenticate,requireSuperAdmin,(req:any,res)=>{
  res.setHeader('Cache-Control','private, no-store');
  const parsed=reviewSchema.safeParse(req.body);
  if(!parsed.success)return res.status(400).json({success:false,error:'تصمیم یا محدوده نامعتبر است.'});
  const target=db.users.find(u=>u.id===req.params.id);
  if(!target)return res.status(404).json({success:false,error:'درخواست یافت نشد.'});
  if(target.id==='usr-super'||target.roles.includes('super-admin')||target.staffAccessRequest?.status!=='pending'||target.deactivatedAt)
    return res.status(409).json({success:false,error:'این درخواست قابل بررسی نیست.'});
  const decision=parsed.data;
  if(decision.decision==='approve'){
    if(process.env.NODE_ENV==='production'&&!target.mobileVerifiedAt)return res.status(409).json({success:false,error:'مالکیت شماره باید تأیید شود.'});
    const scope=decision.scope;
    if(decision.access==='demand'&&(!scope||
      !db.campuses.some(c=>c.id===scope.campusId&&c.active)||
      !db.degreeLevels.some(d=>d.id===scope.degreeLevelId&&d.active)||
      !db.majors.some(m=>m.id===scope.majorId&&m.degreeLevelId===scope.degreeLevelId&&m.active)))
      return res.status(400).json({success:false,error:'محدوده معتبر واحد، مقطع و رشته را انتخاب کنید.'});
    if(decision.access==='panel'&&scope)return res.status(400).json({success:false,error:'نوع دسترسی و محدوده سازگار نیستند.'});
  }
  const previous={...target},auditCount=db.auditLogs.length;
  const approved=decision.decision==='approve';
  target.staffAccessRequest={...target.staffAccessRequest,status:approved?'approved':'rejected',reviewedAt:new Date().toISOString(),reviewedBy:req.user.id};
  target.roles=approved?['admin']:[];
  target.permissions=decision.decision==='approve'?[decision.access==='panel'?'admin.panel.access':'demand.manage']:[];
  target.demandScopes=decision.decision==='approve'&&decision.access==='demand'&&decision.scope?[decision.scope]:[];
  target.sessionVersion=(target.sessionVersion??0)+1;
  db.auditLogs.push({id:'log-'+randomUUID(),adminId:req.user.id,action:approved?'STAFF_ACCESS_APPROVED':'STAFF_ACCESS_REJECTED',entityType:'USER',entityId:target.id,details:JSON.stringify({access:decision.decision==='approve'?decision.access:null}),createdAt:new Date().toISOString()});
  try{db.save();}catch{restoreIdentity(target,previous);db.auditLogs.splice(auditCount);return res.status(503).json({success:false,error:'تصمیم ذخیره نشد.'});}
  return res.json({success:true,data:{id:target.id,status:target.staffAccessRequest.status}});
});

// Only the root may inspect administrator identities and grants.
adminManagementRouter.get('/', authenticate, requireSuperAdmin, (req: any, res) => {
  const admins = db.users
    .filter(u => u.roles.includes('admin') || u.roles.includes('super-admin'))
    .map(u => ({
      id: u.id,
      name: u.name,
      mobile: u.mobile,
      roles: u.roles,
      permissions: u.permissions || [],
      demandScopes: u.demandScopes || [],
      createdBy: u.createdBy,
      createdAt: u.createdAt,
      deactivatedAt: u.deactivatedAt,
    }));

  res.json({ success: true, data: admins });
});

// Only the root owner can assign an administrator to real student-data scopes.
// Granting demand.manage alone must never give access to another department.
const scopesSchema = z.object({
  scopes: z.array(z.object({
    campusId: z.string().min(1).max(120),
    degreeLevelId: z.string().min(1).max(120),
    majorId: z.string().min(1).max(120),
  }).strict()).max(20),
}).strict();

adminManagementRouter.put('/:id/demand-scopes', authenticate, requireSuperAdmin, (req: any, res) => {
  const parsed = scopesSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, error: 'محدودهٔ دسترسی مدیر گروه نامعتبر است.' });
  }
  const target = db.users.find(u => u.id === req.params.id);
  if (!target) return res.status(404).json({ success: false, error: 'مدیر مورد نظر یافت نشد.' });
  if (!target.roles.includes('admin') || target.roles.includes('super-admin')) {
    return res.status(400).json({ success: false, error: 'تنها مدیر عادی می‌تواند محدودهٔ نیازسنجی دریافت کند.' });
  }

  const scopes = parsed.data.scopes;
  const uniqueKeys = new Set(scopes.map(x => [x.campusId,x.degreeLevelId,x.majorId].join(':')));
  if (uniqueKeys.size !== scopes.length || scopes.some(scope =>
    !db.campuses.some(c => c.id === scope.campusId && c.active) ||
    !db.degreeLevels.some(d => d.id === scope.degreeLevelId && d.active) ||
    !db.majors.some(m => m.id === scope.majorId && m.degreeLevelId === scope.degreeLevelId && m.active)
  )) return res.status(400).json({ success: false, error: 'محدوده‌ها باید یکتا و بر اساس واحد، مقطع و رشتهٔ معتبر باشند.' });

  const previousScopes = target.demandScopes;
  const auditCount = db.auditLogs.length;
  target.demandScopes = scopes;
  db.auditLogs.push({
    id: 'audit-demand-scope-' + randomUUID(), adminId: req.user.id,
    action: 'DEMAND_MANAGER_SCOPES_CHANGED', entityType: 'USER', entityId: target.id,
    // Scope IDs may be sensitive in the operational audit; no full payload.
    details: JSON.stringify({ scopeCount: scopes.length }),
    createdAt: new Date().toISOString(),
  });
  try {
    db.save();
  } catch {
    target.demandScopes = previousScopes;
    db.auditLogs.splice(auditCount);
    return res.status(503).json({ success: false, error: 'محدودهٔ دسترسی ذخیره نشد.' });
  }
  return res.json({ success: true, data: { id: target.id, demandScopes: target.demandScopes } });
});


// Owner-issued dedicated account; no public staff registration or plaintext stored password.
const provisionSchema=z.object({
 name:managerNameSchema,mobile:mobileSchema,
 title:z.enum(['department-head','faculty','education','representative','other']),
 access:z.enum(['panel','demand']),
 scope:z.object({campusId:z.string().min(1).max(120),degreeLevelId:z.string().min(1).max(120),majorId:z.string().min(1).max(120)}).strict().optional()
}).strict();
adminManagementRouter.post('/provision-staff',authenticate,requireSuperAdmin,(req:any,res)=>{
 res.setHeader('Cache-Control','private, no-store');
 const parsed=provisionSchema.safeParse(req.body);
 if(!parsed.success)return res.status(400).json({success:false,error:'اطلاعات حساب معتبر نیست.'});
 const {name,mobile,title,access,scope}=parsed.data;
 if(mobileInUse(mobile))return res.status(409).json({success:false,error:'این شماره قبلاً ثبت شده است.'});
 if(access==='demand'&&(!scope||!db.campuses.some(c=>c.id===scope.campusId&&c.active)||!db.degreeLevels.some(d=>d.id===scope.degreeLevelId&&d.active)||!db.majors.some(m=>m.id===scope.majorId&&m.degreeLevelId===scope.degreeLevelId&&m.active)))return res.status(400).json({success:false,error:'محدوده دسترسی معتبر نیست.'});
 if(access==='panel'&&scope)return res.status(400).json({success:false,error:'محدوده با نوع دسترسی سازگار نیست.'});
 const temporaryPassword=randomBytes(18).toString('base64url');
 const user:User={id:'usr-'+randomUUID(),name,mobile,staffTitle:title,roles:['admin'],permissions:[access==='panel'?'admin.panel.access':'demand.manage'],demandScopes:scope?[scope]:[],password:bcrypt.hashSync(temporaryPassword,10),mustChangePassword:true,staffCredentialIssuedAt:new Date().toISOString(),createdBy:req.user.id,createdAt:new Date().toISOString()};
 const count=db.auditLogs.length;
 db.users.push(user);db.auditLogs.push({id:'log-'+randomUUID(),adminId:req.user.id,action:'STAFF_PROVISIONED',entityType:'USER',entityId:user.id,details:JSON.stringify({access,title}),createdAt:new Date().toISOString()});
 try{db.save();}catch{db.data.users=db.users.filter(u=>u.id!==user.id);db.auditLogs.splice(count);return res.status(503).json({success:false,error:'حساب ذخیره نشد.'});}
 return res.status(201).json({success:true,data:{id:user.id,mobile:user.mobile,temporaryPassword}});
});

// Reissue only a not-yet-completed staff invitation, never take over an
// established personal password. Identity, permissions and scopes stay intact.
adminManagementRouter.post('/:id/reissue-staff-password',authenticate,requireSuperAdmin,(req:any,res)=>{
 res.setHeader('Cache-Control','private, no-store');
 if(!z.object({confirm:z.literal(true)}).strict().safeParse(req.body).success)return res.status(400).json({success:false,error:'تأیید صریح الزامی است.'});
 const target=db.users.find(u=>u.id===req.params.id);
 if(!target)return res.status(404).json({success:false,error:'حساب یافت نشد.'});
 if(target.id==='usr-super'||target.roles.includes('super-admin'))return res.status(403).json({success:false,error:'تغییر رمز مدیر ارشد از این مسیر مجاز نیست.'});
 if(!target.staffTitle||!target.mustChangePassword||target.deactivatedAt||staffAccessBlocked(target)||!target.roles.includes('admin')||target.roles.includes('student'))return res.status(409).json({success:false,error:'فقط حساب غیردانشجویی فعال که هنوز رمز شخصی تعیین نکرده است قابل صدور مجدد است.'});
 const previous={...target},auditCount=db.auditLogs.length;
 const temporaryPassword=randomBytes(18).toString('base64url');
 target.password=bcrypt.hashSync(temporaryPassword,10);
 target.sessionVersion=(target.sessionVersion??0)+1;
 target.staffCredentialIssuedAt=new Date().toISOString();
 delete target.staffInviteReservedAt;
 db.auditLogs.push({id:'log-'+randomUUID(),adminId:req.user.id,action:'STAFF_TEMPORARY_PASSWORD_REISSUED',entityType:'USER',entityId:target.id,details:'Prior temporary credential and sessions revoked; identity and grants preserved.',createdAt:new Date().toISOString()});
 try{db.save();}catch{restoreIdentity(target,previous);db.auditLogs.splice(auditCount);return res.status(503).json({success:false,error:'رمز موقت جدید ذخیره نشد.'});}
 return res.json({success:true,data:{id:target.id,mobile:target.mobile,temporaryPassword}});
});

// Create new admin
adminManagementRouter.post('/', authenticate, requireSuperAdmin, (req: any, res) => {
  if (Array.isArray(req.body?.roles) && req.body.roles.includes('super-admin')) {
    return res.status(403).json({ success: false, error: 'ایجاد یا واگذاری نقش مدیر ارشد مجاز نیست.' });
  }
  const parsed = newManagerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, error: 'نام، شماره، رمز یا مجوزهای مدیر معتبر نیست.' });
  }
  const { name, mobile, password, permissions, roles } = parsed.data;
  if (roles && !roles.includes('admin')) {
    return res.status(400).json({ success: false, error: 'این مسیر فقط برای ایجاد مدیر است.' });
  }
  if (mobileInUse(mobile)) {
    return res.status(409).json({ success: false, error: 'کاربری با این شماره موبایل وجود دارد.' });
  }

  // Admin creation always preserves the user's student workspace.
  const userRoles: UserRole[] = ['student', 'admin'];

  const newUser: User = {
    id: `usr-${randomUUID()}`,
    name,
    mobile,
    password: bcrypt.hashSync(password, 10),
    roles: userRoles,
    permissions: permissions ?? [],
    createdBy: req.user.id,
    createdAt: new Date().toISOString()
  };

  const auditCount = db.auditLogs.length;
  db.users.push(newUser);
  db.auditLogs.push({
    id: `log-${randomUUID()}`,
    adminId: req.user.id,
    action: 'ADMIN_CREATED',
    entityType: 'USER',
    entityId: newUser.id,
    details: 'هویت مدیر واگذارشده ایجاد شد.',
    createdAt: new Date().toISOString(),
  });
  try {
    db.save();
  } catch {
    db.data.users = db.users.filter(row => row.id !== newUser.id);
    db.auditLogs.splice(auditCount);
    return res.status(503).json({ success: false, error: 'ایجاد مدیر ذخیره نشد.' });
  }
  res.json({ success: true, message: 'مدیر با موفقیت ایجاد شد.' });
});

// Only the unique root may update delegated identities.
adminManagementRouter.put('/:id', authenticate, requireSuperAdmin, (req: any, res) => {
  const target = db.users.find(u => u.id === req.params.id);
  if (!target) return res.status(404).json({ success: false, error: 'کاربر یافت نشد.' });
  // The verified reserved root cannot be rewritten through delegated management.
  if (target.id === 'usr-super' || target.roles.includes('super-admin')) {
    return res.status(403).json({ success: false, error: 'هویت مدیر ارشد در این مسیر قابل ویرایش نیست.' });
  }

  if (Array.isArray(req.body?.roles) && req.body.roles.includes('super-admin')) {
    return res.status(403).json({ success: false, error: 'ایجاد یا واگذاری نقش مدیر ارشد مجاز نیست.' });
  }
  if(staffAccessBlocked(target))return res.status(409).json({success:false,error:'ابتدا درخواست دسترسی را بررسی کنید.'});
  const parsed = updateManagerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, error: 'داده‌های ویرایش مدیر معتبر نیست.' });
  }
  const { name, mobile, permissions, roles, password } = parsed.data;
  if((target.staffAccessRequest||target.staffTitle)&&(roles!==undefined||mobile!==undefined||password!==undefined))return res.status(400).json({success:false,error:'تغییر هویت یا نقش حساب تأییدشده از این مسیر مجاز نیست.'});
  // Refuse a mobile collision *before* mutating any user attribute.
  if (mobile !== undefined && mobileInUse(mobile, target.id)) {
    return res.status(409).json({ success: false, error: 'این شماره موبایل متعلق به حساب دیگری است.' });
  }

  const previousIdentity: User = { ...target };
  const auditCount = db.auditLogs.length;
  if (name !== undefined) target.name = name;
  if (mobile !== undefined) target.mobile = mobile;
  if (permissions !== undefined) target.permissions = permissions;
  if (roles !== undefined) {
    target.roles = roles.includes('admin') ? ['student', 'admin'] : ['student'];
  }
  if (!target.roles.includes('admin')) {
    target.permissions = [];
    target.demandScopes = [];
  }
  if (password) target.password = bcrypt.hashSync(password, 10);

  // A profile or permission update can change login/authority; force a
  // fresh token rather than leaving old browser sessions apparently valid.
  target.sessionVersion = (target.sessionVersion ?? 0) + 1;
  db.auditLogs.push({
    id: `log-${randomUUID()}`,
    adminId: req.user.id,
    action: 'ADMIN_UPDATED',
    entityType: 'USER',
    entityId: target.id,
    details: 'هویت یا مجوز مدیر واگذارشده ویرایش شد.',
    createdAt: new Date().toISOString(),
  });
  try {
    db.save();
  } catch {
    restoreIdentity(target, previousIdentity);
    db.auditLogs.splice(auditCount);
    return res.status(503).json({ success: false, error: 'ویرایش مدیر ذخیره نشد.' });
  }
  res.json({ success: true, message: 'اطلاعات با موفقیت بروزرسانی شد.' });
});

// Only root may deactivate or reactivate a delegated administrator.
adminManagementRouter.delete('/:id', authenticate, requireSuperAdmin, (req: any, res) => {
  const target = db.users.find(u => u.id === req.params.id);
  if (!target) return res.status(404).json({ success: false, error: 'کاربر یافت نشد.' });

  if(staffAccessBlocked(target))return res.status(409).json({success:false,error:'ابتدا درخواست دسترسی را بررسی کنید.'});
  if (target.roles.includes('super-admin')) {
      return res.status(403).json({ success: false, error: 'غیرفعال‌سازی مدیر ارشد امکان‌پذیر نیست.' });
  }
  
  const previousIdentity: User = { ...target };
  const auditCount = db.auditLogs.length;
  if (target.deactivatedAt) {
      // Reactivate
      target.deactivatedAt = undefined;
      target.deactivatedBy = undefined;
  } else {
      target.deactivatedAt = new Date().toISOString();
      target.deactivatedBy = req.user.id;
  }

  // Reactivation must not revive a JWT issued before deactivation.
  target.sessionVersion = (target.sessionVersion ?? 0) + 1;
  db.auditLogs.push({
    id: `log-${randomUUID()}`,
    adminId: req.user.id,
    action: target.deactivatedAt ? 'ADMIN_DEACTIVATED' : 'ADMIN_REACTIVATED',
    entityType: 'USER',
    entityId: target.id,
    details: target.deactivatedAt ? 'حساب مدیر واگذارشده غیرفعال شد.' : 'حساب مدیر واگذارشده فعال شد.',
    createdAt: new Date().toISOString(),
  });
  try {
    db.save();
  } catch {
    restoreIdentity(target, previousIdentity);
    db.auditLogs.splice(auditCount);
    return res.status(503).json({ success: false, error: 'وضعیت مدیر ذخیره نشد.' });
  }
  res.json({ success: true, message: target.deactivatedAt ? 'کاربر غیرفعال شد.' : 'کاربر مجدداً فعال شد.' });
});
