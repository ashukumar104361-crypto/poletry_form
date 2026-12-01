import dotenv from 'dotenv'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'
import rateLimit from 'express-rate-limit'
import multer from 'multer'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { Pool } from 'pg'
import { PGlite } from '@electric-sql/pglite'
import { z } from 'zod'
import path from 'node:path'
import fs from 'node:fs'
import crypto from 'node:crypto'
import { fileTypeFromFile } from 'file-type'
import { fileURLToPath } from 'node:url'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
dotenv.config({ path: path.join(projectRoot, '.env') })

const app = express()
const useLocalPglite = process.env.NODE_ENV !== 'production' && (process.env.LOCAL_DATABASE === 'pglite' || !process.env.DATABASE_URL)
const pool = useLocalPglite
  ? new PGlite(path.join(projectRoot, 'server', 'data'))
  : new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : undefined })
const port = Number(process.env.PORT || 4000)
const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173'
const uploadDir = path.resolve(process.env.UPLOAD_DIR || 'uploads')
fs.mkdirSync(uploadDir, { recursive: true })
const db = (sql, params = []) => pool.query(sql, params)

app.set('trust proxy', 1)
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }))
app.use(cors({ origin: clientUrl, credentials: true }))
app.use(express.json({ limit: '100kb' }))
app.use(cookieParser())
app.use('/uploads', express.static(uploadDir, { maxAge: '7d', immutable: true }))
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 250, standardHeaders: true, legacyHeaders: false }))
app.use('/api/auth/login', rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: true, legacyHeaders: false }))

const fail = (res, status, message) => res.status(status).json({ error: message })
const parse = (schema, data, res) => { const result = schema.safeParse(data); if (!result.success) { fail(res, 400, result.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ')); return null } return result.data }
const loginSchema = z.object({ email: z.string().email().max(254), password: z.string().min(1).max(256) })
const personSchema = z.object({ name: z.string().trim().min(2).max(100), email: z.string().email().max(254), phone: z.string().trim().regex(/^\+?[0-9() .-]{7,20}$/), city: z.string().trim().max(100).optional().default(''), state: z.string().trim().max(100).optional().default(''), message: z.string().trim().max(2000).optional().default(''), consent: z.literal(true) })
const volunteerSchema = personSchema.extend({ availability: z.string().trim().max(100).optional().default(''), interests: z.string().trim().max(300).optional().default('') })
const contactSchema = z.object({ name: z.string().trim().min(2).max(100), email: z.string().email().max(254), subject: z.string().trim().max(150).optional().default(''), message: z.string().trim().min(10).max(3000) })
const text = z.string().trim().max(6000)
const optionalUrl = z.string().trim().max(500).refine(v => !v || /^https?:\/\//i.test(v) || /^\/uploads\/[\w.-]+$/i.test(v), 'Must be an http(s) URL or uploaded media path')
const schemas = {
  news: z.object({ title_en: z.string().trim().min(3).max(200), title_hi: text.optional().default(''), summary_en: text.optional().default(''), summary_hi: text.optional().default(''), content_en: text.optional().default(''), content_hi: text.optional().default(''), image_url: optionalUrl.optional().default(''), category: z.string().trim().max(60).optional().default('Update'), published: z.boolean().optional().default(true) }),
  leaders: z.object({ name_en: z.string().trim().min(2).max(100), name_hi: text.optional().default(''), title_en: z.string().trim().max(150).optional().default(''), title_hi: text.optional().default(''), bio_en: text.optional().default(''), bio_hi: text.optional().default(''), image_url: optionalUrl.optional().default(''), social_url: optionalUrl.optional().default(''), sort_order: z.number().int().optional().default(0), published: z.boolean().optional().default(true) }),
  events: z.object({ title_en: z.string().trim().min(3).max(200), title_hi: text.optional().default(''), description_en: text.optional().default(''), description_hi: text.optional().default(''), location_en: z.string().trim().max(200).optional().default(''), location_hi: text.optional().default(''), starts_at: z.string().datetime(), ends_at: z.string().datetime().optional().nullable(), image_url: optionalUrl.optional().default(''), published: z.boolean().optional().default(true) }),
  gallery: z.object({ title_en: z.string().trim().min(2).max(200), title_hi: text.optional().default(''), description_en: text.optional().default(''), description_hi: text.optional().default(''), media_type: z.enum(['photo','video']), media_url: optionalUrl, thumbnail_url: optionalUrl.optional().default(''), published: z.boolean().optional().default(true) }),
  settings: z.object({ name_en: z.string().trim().min(2).max(100), name_hi: z.string().trim().max(100), tagline_en: z.string().trim().max(200), tagline_hi: z.string().trim().max(200), description_en: text, description_hi: text, logo_url: optionalUrl, primary_color: z.string().regex(/^#[\da-fA-F]{6}$/), secondary_color: z.string().regex(/^#[\da-fA-F]{6}$/), accent_color: z.string().regex(/^#[\da-fA-F]{6}$/), social_links: z.record(z.string(), optionalUrl), contact_email: z.string().email(), contact_phone: z.string().max(40), contact_address: z.string().max(300), hero_title_en: z.string().max(200), hero_title_hi: z.string().max(200), hero_subtitle_en: z.string().max(500), hero_subtitle_hi: z.string().max(500) })
}
function auth(req, res, next) {
  const token = req.cookies.admin_token || (req.headers.authorization || '').replace(/^Bearer\s+/i, '')
  if (req.cookies.admin_token && !['GET','HEAD','OPTIONS'].includes(req.method) && req.get('origin') !== clientUrl) return fail(res, 403, 'Request origin is not allowed.')
  try { if (!token || !process.env.JWT_SECRET) throw new Error(); req.admin = jwt.verify(token, process.env.JWT_SECRET); next() }
  catch { return fail(res, 401, 'Please sign in to continue.') }
}

app.get('/api/health', async (_req, res) => { try { await db('SELECT 1'); res.json({ status: 'ok', database: 'connected' }) } catch { fail(res, 503, 'Database unavailable') } })
app.get('/api/settings', async (_req, res) => { try { const { rows } = await db('SELECT * FROM site_settings WHERE id=1'); res.json(rows[0] || {}) } catch { fail(res, 500, 'Could not load website settings') } })
app.post('/api/auth/login', async (req, res) => {
  const data = parse(loginSchema, req.body, res); if (!data) return
  try {
    const { rows } = await db('SELECT id,email,password_hash FROM admins WHERE lower(email)=lower($1)', [data.email])
    const admin = rows[0]
    const valid = admin ? await bcrypt.compare(data.password, admin.password_hash) : await bcrypt.compare(data.password, '$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalid')
    if (!admin || !valid) return fail(res, 401, 'Email or password is incorrect.')
    const token = jwt.sign({ id: admin.id, email: admin.email }, process.env.JWT_SECRET, { expiresIn: '8h' })
    const secureCookie = process.env.COOKIE_SECURE === 'true'
    res.cookie('admin_token', token, { httpOnly: true, sameSite: secureCookie ? 'none' : 'lax', secure: secureCookie, maxAge: 8 * 60 * 60 * 1000 }).json({ email: admin.email })
  } catch { fail(res, 500, 'Could not sign in.') }
})
app.post('/api/auth/logout', (_req, res) => { const secureCookie = process.env.COOKIE_SECURE === 'true'; res.clearCookie('admin_token', { httpOnly: true, sameSite: secureCookie ? 'none' : 'lax', secure: secureCookie }).json({ ok: true }) })
app.get('/api/auth/me', auth, (req, res) => res.json({ email: req.admin.email }))

for (const [table, pathName, order] of [['leaders','leaders','sort_order ASC, id DESC'],['news','news','created_at DESC'],['events','events','starts_at ASC'],['gallery','gallery','created_at DESC']]) {
  app.get(`/api/${pathName}`, async (req, res) => {
    const page = Math.max(1, Number.parseInt(req.query.page || '1', 10) || 1), limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit || '12', 10) || 12))
    const search = String(req.query.search || '').slice(0, 100), adminView = req.query.admin === 'true' && req.admin
    try {
      const conditions = adminView ? [] : ['published = true'], params = []
      if (table === 'gallery' && ['photo','video'].includes(req.query.media_type)) { params.push(req.query.media_type); conditions.push(`media_type = $${params.length}`) }
      params.push(limit, (page - 1) * limit)
      const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
      const { rows } = await db(`SELECT * FROM ${table} ${where} ORDER BY ${order} LIMIT $${params.length - 1} OFFSET $${params.length}`, params)
      res.json({ items: rows, page, limit })
    } catch { fail(res, 500, `Could not load ${pathName}`) }
  })
  app.post(`/api/${pathName}`, auth, async (req, res) => {
    const data = parse(schemas[table], req.body, res); if (!data) return
    const columns = Object.keys(data), values = Object.values(data)
    try { const { rows } = await db(`INSERT INTO ${table} (${columns.join(',')}) VALUES (${values.map((_,i)=>`$${i+1}`).join(',')}) RETURNING *`, values); res.status(201).json(rows[0]) } catch { fail(res, 500, `Could not create ${table} item`) }
  })
  app.put(`/api/${pathName}/:id`, auth, async (req, res) => {
    const id = Number(req.params.id), data = parse(schemas[table], req.body, res); if (!Number.isInteger(id) || id < 1) return fail(res, 400, 'Invalid item id.'); if (!data) return
    const columns = Object.keys(data), values = [...Object.values(data), id]
    try { const { rows } = await db(`UPDATE ${table} SET ${columns.map((c,i)=>`${c}=$${i+1}`).join(',')} WHERE id=$${values.length} RETURNING *`, values); rows[0] ? res.json(rows[0]) : fail(res, 404, 'Item not found.') } catch { fail(res, 500, `Could not update ${table} item`) }
  })
  app.delete(`/api/${pathName}/:id`, auth, async (req, res) => { const id=Number(req.params.id); if(!Number.isInteger(id)||id<1)return fail(res,400,'Invalid item id.'); try { const r=await db(`DELETE FROM ${table} WHERE id=$1`,[id]); (r.rowCount ?? r.affectedRows ?? 0) > 0 ? res.json({ok:true}) : fail(res,404,'Item not found.') } catch { fail(res,500,`Could not delete ${table} item`) } })
}

// Public lists use no admin query; admin routes below add a protected complete list.
for (const table of ['leaders','news','events','gallery']) app.get(`/api/admin/${table}`, auth, async (req,res)=>{
  const page=Math.max(1,Number.parseInt(req.query.page||'1',10)||1),limit=Math.min(100,Math.max(1,Number.parseInt(req.query.limit||'50',10)||50)),search=String(req.query.search||'').slice(0,100)
  try { const {rows}=await db(`SELECT * FROM ${table} WHERE (to_jsonb(${table})::text ILIKE $1) ORDER BY id DESC LIMIT $2 OFFSET $3`,[`%${search}%`,limit,(page-1)*limit]);res.json({items:rows,page,limit}) } catch { fail(res,500,`Could not load ${table}`) }
})
app.put('/api/settings', auth, async (req,res)=>{const data=parse(schemas.settings,req.body,res);if(!data)return;const c=Object.keys(data),v=Object.values(data);try{const {rows}=await db(`UPDATE site_settings SET ${c.map((k,i)=>`${k}=$${i+1}`).join(',')},updated_at=now() WHERE id=1 RETURNING *`,v);res.json(rows[0])}catch{fail(res,500,'Could not update website settings')}})

app.post('/api/members', rateLimit({ windowMs: 60*60*1000, limit: 5 }), async (req,res)=>{const d=parse(personSchema,req.body,res);if(!d)return;try{await db('INSERT INTO members(name,email,phone,city,state,message,consent) VALUES($1,$2,$3,$4,$5,$6,$7)',[d.name,d.email,d.phone,d.city,d.state,d.message,d.consent]);res.status(201).json({message:'Thank you. Your membership request has been received.'})}catch{fail(res,500,'Could not submit your registration. Please try again.')}})
app.post('/api/volunteers', rateLimit({ windowMs: 60*60*1000, limit: 5 }), async (req,res)=>{const d=parse(volunteerSchema,req.body,res);if(!d)return;try{await db('INSERT INTO volunteers(name,email,phone,city,availability,interests,message,consent) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[d.name,d.email,d.phone,d.city,d.availability,d.interests,d.message,d.consent]);res.status(201).json({message:'Thank you. Your volunteer application has been received.'})}catch{fail(res,500,'Could not submit your application. Please try again.')}})
app.post('/api/contact', rateLimit({ windowMs: 60*60*1000, limit: 8 }), async (req,res)=>{const d=parse(contactSchema,req.body,res);if(!d)return;try{await db('INSERT INTO contact_messages(name,email,subject,message) VALUES($1,$2,$3,$4)',[d.name,d.email,d.subject,d.message]);res.status(201).json({message:'Your message has been sent. Thank you for reaching out.'})}catch{fail(res,500,'Could not send your message. Please try again.')}})
app.get('/api/admin/submissions/:kind', auth, async (req,res)=>{const map={members:'members',volunteers:'volunteers',messages:'contact_messages'},table=map[req.params.kind];if(!table)return fail(res,404,'Unknown submission type.');const page=Math.max(1,Number(req.query.page)||1),limit=Math.min(100,Math.max(1,Number(req.query.limit)||50)),search=String(req.query.search||'').slice(0,100);try{const {rows}=await db(`SELECT * FROM ${table} WHERE concat_ws(' ',name,email,phone,city,message) ILIKE $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,[`%${search}%`,limit,(page-1)*limit]);res.json({items:rows,page,limit})}catch{fail(res,500,'Could not load submissions')}})
app.patch('/api/admin/submissions/:kind/:id', auth, async (req,res)=>{const map={members:'members',volunteers:'volunteers',messages:'contact_messages'},table=map[req.params.kind],id=Number(req.params.id);if(!table||!Number.isInteger(id)||id<1)return fail(res,400,'Invalid submission.');const status=z.string().max(30).safeParse(req.body.status);if(!status.success)return fail(res,400,'Invalid status.');const allowed=table==='contact_messages'?['new','read','replied','archived']:['new','contacted','approved','declined'];if(!allowed.includes(status.data))return fail(res,400,'Invalid status.');try{const {rows}=await db(`UPDATE ${table} SET status=$1 WHERE id=$2 RETURNING *`,[status.data,id]);rows[0]?res.json(rows[0]):fail(res,404,'Submission not found.')}catch{fail(res,500,'Could not update submission')}})

const storage=multer.diskStorage({destination:(_req,_file,cb)=>cb(null,uploadDir),filename:(_req,_file,cb)=>cb(null,crypto.randomUUID())})
const upload=multer({storage,limits:{fileSize:8*1024*1024},fileFilter:(_req,file,cb)=>cb(null,['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm'].includes(file.mimetype))})
app.post('/api/admin/upload',auth,(req,res)=>upload.single('file')(req,res,async err=>{if(err)return fail(res,400,err.code==='LIMIT_FILE_SIZE'?'File must be 8 MB or smaller.':'Invalid file upload.');if(!req.file)return fail(res,400,'Choose a supported image or video file.');try{const detected=await fileTypeFromFile(req.file.path),allowed=new Set(['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm']);if(!detected||!allowed.has(detected.mime)){await fs.promises.unlink(req.file.path);return fail(res,400,'File contents are not a supported image or video.')}const filename=`${crypto.randomUUID()}.${detected.ext}`;await fs.promises.rename(req.file.path,path.join(uploadDir,filename));res.status(201).json({url:`/uploads/${filename}`,type:detected.mime.startsWith('video/')?'video':'photo'})}catch{await fs.promises.unlink(req.file.path).catch(()=>{});fail(res,400,'Could not validate uploaded file.')}}))

app.use((_req,res)=>fail(res,404,'Not found.'))
app.use((err,_req,res,_next)=>{console.error(err);fail(res,500,'Something went wrong.')})

async function bootstrap(){
  if(!process.env.JWT_SECRET||process.env.JWT_SECRET.length<32){console.error('JWT_SECRET must be set to a value of at least 32 characters.');process.exit(1)}
  if(useLocalPglite){
    await pool.waitReady
    await pool.exec(fs.readFileSync(path.join(projectRoot,'server','schema.sql'),'utf8'))
    console.log(`Using local PostgreSQL database at ${path.join(projectRoot,'server','data')}`)
  }
  if(process.env.ADMIN_EMAIL&&process.env.ADMIN_PASSWORD){
    const email=process.env.ADMIN_EMAIL.trim().toLowerCase(), password=process.env.ADMIN_PASSWORD
    if(password==='replace-with-a-unique-strong-password'||password.length<12){console.error('Set ADMIN_PASSWORD to a unique password with at least 12 characters.');process.exit(1)}
    const hash=await bcrypt.hash(password,12)
    await db('INSERT INTO admins(email,password_hash) VALUES($1,$2) ON CONFLICT(email) DO NOTHING',[email,hash])
  } else {console.warn('ADMIN_EMAIL and ADMIN_PASSWORD are unset. Create an admin row securely before using the dashboard.')}
  await db('SELECT 1')
  app.listen(port,()=>console.log(`Janpath API listening on :${port}`))
}
bootstrap().catch(error=>{console.error('Server startup failed:',error.message);process.exit(1)})
