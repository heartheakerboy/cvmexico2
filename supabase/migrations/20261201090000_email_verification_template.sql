-- Branded verification email template (Spanish) for CVAI's own SMTP sender.
--
-- Used by sendTemplateEmail with slug 'email-verification' (see resendVerificationEmail
-- in src/lib/smtp.functions.ts). The fallback HTML in that file matches this design;
-- this database row takes precedence whenever it exists and is active.
--
-- How to apply: run this file in the Supabase SQL Editor (or `supabase db push`).
-- It is safe to run more than once: any existing 'email-verification' row is replaced.

DELETE FROM email_templates WHERE slug = 'email-verification';

-- NOTE: "name" is NOT NULL with no default, so it must be included in the INSERT.
INSERT INTO email_templates (name, slug, subject, body, active)
VALUES (
  'Verificación de correo electrónico',
  'email-verification',
  'Confirma tu correo electrónico en CVAI',
  $cvai_email_body$<div style="background-color: #eef2f7; padding: 32px 12px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
  <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
    <div style="height: 4px; background-color: #2563eb;"></div>
    <div style="text-align: center; padding: 28px 32px 8px 32px;">
      <div style="font-size: 30px; font-weight: 800; letter-spacing: -0.5px; color: #0f172a;">CV<span style="color: #2563eb;">AI</span></div>
      <p style="color: #64748b; font-size: 11px; margin: 4px 0 0 0; text-transform: uppercase; letter-spacing: 2px; font-weight: 600;">Curriculum Vitae AI</p>
    </div>
    <div style="padding: 24px 32px 8px 32px;">
      <h1 style="color: #0f172a; margin: 0 0 16px 0; font-size: 24px; font-weight: 800; text-align: center;">¡Bienvenido a CVAI!</h1>
      <p style="color: #334155; font-size: 15px; line-height: 1.6; margin: 0 0 16px 0;">Hola {{name}},</p>
      <p style="color: #334155; font-size: 15px; line-height: 1.6; margin: 0 0 16px 0;">Gracias por crear tu cuenta en CVAI. Para activarla y empezar a crear tu currículum profesional con inteligencia artificial, confirma tu correo electrónico haciendo clic en el botón de abajo:</p>
      <div style="text-align: center; margin: 28px 0;">
        <a href="{{link}}" style="display: inline-block; background-color: #2563eb; color: #ffffff; font-size: 16px; font-weight: 700; text-decoration: none; padding: 14px 32px; border-radius: 8px;">Confirmar mi correo electrónico</a>
      </div>
      <p style="color: #64748b; font-size: 13px; line-height: 1.6; margin: 0 0 8px 0;">Si el botón no funciona, copia y pega este enlace en tu navegador:</p>
      <p style="color: #2563eb; font-size: 13px; line-height: 1.6; margin: 0 0 16px 0; word-break: break-all;"><a href="{{link}}" style="color: #2563eb; text-decoration: underline; word-break: break-all;">{{link}}</a></p>
      <div style="background-color: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 12px 16px; margin: 0 0 16px 0;">
        <p style="color: #1e40af; font-size: 13px; line-height: 1.5; margin: 0;">Este enlace expirará en 24 horas. Si no lo usas a tiempo, puedes solicitar uno nuevo desde la página de inicio de sesión.</p>
      </div>
      <p style="color: #334155; font-size: 15px; line-height: 1.6; margin: 0 0 16px 0;">Con CVAI podrás crear tu currículum en minutos con IA, elegir entre más de 100 plantillas optimizadas para ATS y descargarlo en PDF.</p>
      <p style="color: #64748b; font-size: 13px; line-height: 1.6; margin: 0;">Si no creaste esta cuenta, puedes ignorar este mensaje de forma segura.</p>
    </div>
    <div style="background-color: #f8fafc; padding: 20px 32px; border-top: 1px solid #f1f5f9; text-align: center;">
      <p style="color: #64748b; font-size: 12px; line-height: 1.6; margin: 0;">CVAI — Crea un currículum profesional con IA, optimizado para ATS.</p>
      <p style="margin: 6px 0 0 0;"><a href="https://www.cvai.com.mx" style="color: #2563eb; font-size: 12px; font-weight: 600; text-decoration: none;">www.cvai.com.mx</a></p>
      <p style="color: #94a3b8; font-size: 11px; margin: 8px 0 0 0;">© 2026 CVAI. Todos los derechos reservados.</p>
    </div>
  </div>
</div>
$cvai_email_body$,
  true
);

-- ============================================================================
-- SUPABASE DASHBOARD VARIANT (built-in GoTrue mailer)
-- ----------------------------------------------------------------------------
-- The plain Supabase confirmation email is what users get if signup ever falls
-- back to GoTrue's own mailer. To brand that email too, paste the HTML below
-- into: Supabase Dashboard -> Authentication -> Email Templates
-- -> "Confirm signup" (Subject: Confirma tu correo electrónico en CVAI).
-- Same design, but uses GoTrue template variables {{ .ConfirmationURL }} and
-- {{ .Email }} instead of the app's {{name}} / {{link}} placeholders.
-- ============================================================================
/*
<div style="background-color: #eef2f7; padding: 32px 12px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
  <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
    <div style="height: 4px; background-color: #2563eb;"></div>
    <div style="text-align: center; padding: 28px 32px 8px 32px;">
      <div style="font-size: 30px; font-weight: 800; letter-spacing: -0.5px; color: #0f172a;">CV<span style="color: #2563eb;">AI</span></div>
      <p style="color: #64748b; font-size: 11px; margin: 4px 0 0 0; text-transform: uppercase; letter-spacing: 2px; font-weight: 600;">Curriculum Vitae AI</p>
    </div>
    <div style="padding: 24px 32px 8px 32px;">
      <h1 style="color: #0f172a; margin: 0 0 16px 0; font-size: 24px; font-weight: 800; text-align: center;">¡Bienvenido a CVAI!</h1>
      <p style="color: #334155; font-size: 15px; line-height: 1.6; margin: 0 0 16px 0;">Hola,</p>
      <p style="color: #334155; font-size: 15px; line-height: 1.6; margin: 0 0 16px 0;">Estás confirmando la cuenta de <strong>{{ .Email }}</strong>.</p>

      <p style="color: #334155; font-size: 15px; line-height: 1.6; margin: 0 0 16px 0;">Gracias por crear tu cuenta en CVAI. Para activarla y empezar a crear tu currículum profesional con inteligencia artificial, confirma tu correo electrónico haciendo clic en el botón de abajo:</p>
      <div style="text-align: center; margin: 28px 0;">
        <a href="{{ .ConfirmationURL }}" style="display: inline-block; background-color: #2563eb; color: #ffffff; font-size: 16px; font-weight: 700; text-decoration: none; padding: 14px 32px; border-radius: 8px;">Confirmar mi correo electrónico</a>
      </div>
      <p style="color: #64748b; font-size: 13px; line-height: 1.6; margin: 0 0 8px 0;">Si el botón no funciona, copia y pega este enlace en tu navegador:</p>
      <p style="color: #2563eb; font-size: 13px; line-height: 1.6; margin: 0 0 16px 0; word-break: break-all;"><a href="{{ .ConfirmationURL }}" style="color: #2563eb; text-decoration: underline; word-break: break-all;">{{ .ConfirmationURL }}</a></p>
      <div style="background-color: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 12px 16px; margin: 0 0 16px 0;">
        <p style="color: #1e40af; font-size: 13px; line-height: 1.5; margin: 0;">Este enlace expirará en 24 horas. Si no lo usas a tiempo, puedes solicitar uno nuevo desde la página de inicio de sesión.</p>
      </div>
      <p style="color: #334155; font-size: 15px; line-height: 1.6; margin: 0 0 16px 0;">Con CVAI podrás crear tu currículum en minutos con IA, elegir entre más de 100 plantillas optimizadas para ATS y descargarlo en PDF.</p>
      <p style="color: #64748b; font-size: 13px; line-height: 1.6; margin: 0;">Si no creaste esta cuenta, puedes ignorar este mensaje de forma segura.</p>
    </div>
    <div style="background-color: #f8fafc; padding: 20px 32px; border-top: 1px solid #f1f5f9; text-align: center;">
      <p style="color: #64748b; font-size: 12px; line-height: 1.6; margin: 0;">CVAI — Crea un currículum profesional con IA, optimizado para ATS.</p>
      <p style="margin: 6px 0 0 0;"><a href="https://www.cvai.com.mx" style="color: #2563eb; font-size: 12px; font-weight: 600; text-decoration: none;">www.cvai.com.mx</a></p>
      <p style="color: #94a3b8; font-size: 11px; margin: 8px 0 0 0;">© 2026 CVAI. Todos los derechos reservados.</p>
    </div>
  </div>
</div>

*/
