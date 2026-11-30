# CVAI — Crea tu CV profesional con IA

CVAI (Curriculum Vitae AI) es un constructor de currículum con inteligencia
artificial para el mercado laboral mexicano, en https://www.cvai.com.mx.
Plantillas compatibles con ATS, redacción con IA en español de México y
exportación en PDF/DOCX. Planes Gratis y Pro (MXN, pago con tarjeta, OXXO
o SPEI).

## Stack

- TanStack Start + React 19 + TanStack Router + TanStack Query
- Vite 8 + Tailwind CSS 4 (configuración vía `@lovable.dev/vite-tanstack-config`)
- Supabase (Auth, Postgres, Storage) vía `@supabase/supabase-js`
- Cloudflare Workers (Nitro) + D1 — ver `wrangler.toml`
- shadcn/ui + Radix UI, lucide-react, framer-motion
- Exportación: `html2canvas` + `jspdf` (PDF), `docx` (DOCX)
- Correo transaccional: `nodemailer` (SMTP)
- Pagos: LemonSqueezy (checkout + webhook)

## Desarrollo local

```bash
npm install
npm run dev
```

Scripts disponibles (`package.json`):

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo (`vite dev`) |
| `npm run build` | Build de producción (`vite build`) |
| `npm run build:dev` | Build en modo desarrollo |
| `npm run preview` | Vista previa del build (`vite preview`) |
| `npm run lint` | ESLint |
| `npm run format` | Prettier |

No hay script de tests ni de deploy en `package.json`, y la versión de
Node no está fijada en el repo (sin `.nvmrc` ni campo `engines`).

## Variables de entorno

Crea un archivo `.env` (no existe `.env.example` en el repo). Variables
requeridas — el cliente de Supabase lanza un error si faltan
(`src/integrations/supabase/client.ts`):

```env
VITE_SUPABASE_URL=https://<tu-proyecto>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
VITE_SITE_URL=https://www.cvai.com.mx
```

Solo servidor (nunca exponer en el cliente):

```env
SUPABASE_SERVICE_ROLE_KEY=sb_secret_...
LEMONSQUEEZY_WEBHOOK_SECRET=<secreto-del-webhook>
```

SMTP (valores por defecto en `src/lib/smtp.server.ts`; la configuración
activa vive en la tabla `system_settings` de Supabase, clave
`smtp_config`):

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
SMTP_FROM=soporte@cvai.com.mx
SMTP_FROM_NAME=CVAI (Curriculum Vitae AI)
SMTP_REPLY_TO=soporte@cvai.com.mx
```

## Deploy

El deploy de producción es Cloudflare Workers (`wrangler.toml`):
worker `cvai`, entrada `.output/server/index.mjs`, assets en
`.output/public`, base de datos D1 `cvai-db` (binding `DB`) y variables
públicas en `[vars]` (Supabase URL/clave publicable y `VITE_SITE_URL`).
Los secretos (`SUPABASE_SERVICE_ROLE_KEY`, etc.) se configuran con
`wrangler secret put` o desde el dashboard de Cloudflare, nunca en el
repo. Si la variable de entorno `VERCEL` está definida, Nitro usa el
preset de Vercel (`vite.config.ts`).

El servidor personalizado (`src/server.ts`) sirve el `sitemap.xml`
dinámico, el webhook de LemonSqueezy (`/api/lemonsqueezy-webhook`),
el endpoint de IndexNow (`/api/indexnow`), redirecciones 301 de las
guías antiguas (`/guias/*` → `/blog/*`) y endpoints de auth D1
(`/api/auth/*`).

## Notas

- Este proyecto está conectado a Lovable (`AGENTS.md`): no reescribas
  el historial publicado (sin force-push, rebase ni amend de commits
  ya publicados). Los commits que subas a la rama conectada se
  sincronizan con Lovable.
- Las rutas se generan automáticamente (`src/routeTree.gen.ts`): no
  editar a mano.
- Licencia: sin archivo de licencia en el repo.
