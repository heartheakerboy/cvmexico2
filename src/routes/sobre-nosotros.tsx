import { createFileRoute, Link } from "@tanstack/react-router";
import { LegalPageLayout, type TocSection } from "@/components/legal-page-layout";
import { useSettings } from "@/lib/settings";
import { useCompanyLegalConfig } from "@/lib/legal-config";
import {
  Heart, BookOpen, Wrench, CheckCircle2, ShieldCheck,
  ArrowRight, Sparkles
} from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/sobre-nosotros")({
  head: () => ({
    meta: [
      { title: "Sobre Nosotros | CVAI (Curriculum Vitae AI)" },
      {
        name: "description",
        content: "Conoce la historia de CVAI: la plataforma mexicana para crear tu CV profesional gratis, en español y en minutos, con plantillas ATS, verificador gratuito e IA que te ayuda a escribir sin inventar experiencia.",
      },
      { property: "og:title", content: "Sobre Nosotros | CVAI" },
      { property: "og:description", content: "Nuestra historia: que ninguna persona capaz pierda una oportunidad por culpa de su CV." },
      { property: "og:url", content: "https://www.cvai.com.mx/sobre-nosotros" },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "canonical", href: "https://www.cvai.com.mx/sobre-nosotros" }],
  }),
  component: AboutPageComponent,
});

function AboutPageComponent() {
  const { lang } = useSettings();
  const cfg = useCompanyLegalConfig();
  const isEn = lang === "en";

  const sections: TocSection[] = isEn
    ? [
        { id: "welcome", title: "Welcome to CVAI" },
        { id: "our-story", title: "Our Story" },
        { id: "what-we-do", title: "What We Do" },
        { id: "why-people-choose-us", title: "Why People Choose Us" },
        { id: "our-promise", title: "Our Promise" },
        { id: "thank-you", title: "Thank You" },
      ]
    : [
        { id: "bienvenido", title: "Bienvenido a CVAI" },
        { id: "nuestra-historia", title: "Nuestra historia" },
        { id: "que-hacemos", title: "Qué hacemos" },
        { id: "por-que-nos-eligen", title: "Por qué la gente nos elige" },
        { id: "nuestra-promesa", title: "Nuestra promesa" },
        { id: "gracias", title: "Gracias" },
      ];

  const whatWeDo = isEn
    ? [
        ["ATS-friendly templates", "Clean, professional designs that automated filters can read without confusion."],
        ["Free ATS checker", "Upload your CV and see what to improve — free and with no account required."],
        ["Write with AI", "Help drafting your summary, experience and achievements, in your own words and without inventing anything."],
        ["Interview simulator", "Practice your answers before the real interview, with feedback at the end."],
        ["Download in PDF or DOCX", "Your CV ready to send, in the format each job posting asks for."],
      ]
    : [
        ["Plantillas compatibles con ATS", "Diseños limpios y profesionales que los filtros automáticos pueden leer sin confundirse."],
        ["Verificador ATS gratuito", "Sube tu CV y descubre qué mejorar, gratis y sin necesidad de crear una cuenta."],
        ["Escribir con IA", "Ayuda para redactar tu resumen, tu experiencia y tus logros, con tus palabras y sin inventar nada."],
        ["Simulador de entrevistas", "Practica tus respuestas antes de la entrevista real y recibe retroalimentación al final."],
        ["Descarga en PDF o DOCX", "Tu CV listo para enviar, en el formato que pida cada vacante."],
      ];

  const whyUs = isEn
    ? [
        "Free to start — create your first CV without paying.",
        "In Spanish, made for Mexico — not a translated foreign tool.",
        "We never invent your experience. Your story stays yours.",
        "Simple for everyone: students, recent graduates and first-time job seekers.",
        "Clear pricing in pesos: Pro is $99 MXN/month if you want more.",
      ]
    : [
        "Gratis para empezar: crea tu primer CV sin pagar.",
        "En español y pensado para México, no una herramienta extranjera traducida.",
        "Nunca inventamos tu experiencia. Tu historia sigue siendo tuya.",
        "Simple para todos: estudiantes, recién egresados y quien busca su primer empleo.",
        "Precios claros en pesos: Pro cuesta $99 MXN al mes si quieres más.",
      ];

  return (
    <LegalPageLayout
      title={isEn ? "About Us — CVAI" : "Sobre Nosotros — CVAI"}
      subtitle={
        isEn
          ? "Welcome. This is the story of why CVAI exists, and who we built it for."
          : "Bienvenido. Esta es la historia de por qué existe CVAI, y para quién lo construimos."
      }
      badge={isEn ? "Our Story" : "Nuestra Historia"}
      lastUpdated={cfg.termsUpdated}
      sections={sections}
    >
      {/* Welcome */}
      <section id={isEn ? "welcome" : "bienvenido"} className="space-y-4">
        <h2 className="text-xl md:text-2xl font-bold font-display text-foreground flex items-center gap-2">
          <Heart className="h-5 w-5 text-primary" />
          {isEn ? "Welcome to CVAI" : "Bienvenido a CVAI"}
        </h2>
        <p>
          {isEn
            ? "Hello, and thank you for stopping by. CVAI (Curriculum Vitae AI) is a small platform with a simple idea: nobody capable should lose a job opportunity just because of their CV."
            : "Hola, y gracias por estar aquí. CVAI (Curriculum Vitae AI) es una plataforma pequeña con una idea simple: ninguna persona capaz debería perder una oportunidad de empleo por culpa de su CV."}
        </p>
        <p>
          {isEn
            ? "If you are looking for work right now, we know how it feels. You send your CV again and again, and many times nobody answers. It is easy to think the problem is you. Very often, it is not."
            : "Si estás buscando empleo en este momento, sabemos cómo se siente. Envías tu CV una y otra vez, y muchas veces nadie responde. Es fácil pensar que el problema eres tú. Muy seguido, no lo eres."}
        </p>
      </section>

      {/* Our story */}
      <section id={isEn ? "our-story" : "nuestra-historia"} className="space-y-4">
        <h2 className="text-xl md:text-2xl font-bold font-display text-foreground flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-primary" />
          {isEn ? "Our Story" : "Nuestra historia"}
        </h2>
        <p>
          {isEn
            ? "In Mexico, many capable people lose opportunities before a human being even reads their CV. Companies use automated filters (called ATS) that discard resumes with confusing formats or missing keywords. Other people simply do not know how to write what they know how to do — especially students, recent graduates, and anyone looking for their first job in sales, customer service or operations."
            : "En México, mucha gente capaz pierde oportunidades antes de que una persona lea su CV. Las empresas usan filtros automáticos (llamados ATS) que descartan currículums con formatos confusos o sin las palabras clave correctas. Otras personas simplemente no saben cómo escribir lo que saben hacer, sobre todo estudiantes, recién egresados y quien busca su primer empleo en ventas, atención a clientes u operaciones."}
        </p>
        <p>
          {isEn
            ? "And the tools that already existed did not help much: expensive, priced in dollars, in English, and made for other countries. Paying a lot just to find out if your CV works did not feel fair."
            : "Y las herramientas que ya existían no ayudaban mucho: caras, con precios en dólares, en inglés y hechas para otros países. Pagar mucho solo para descubrir si tu CV funciona no se sentía justo."}
        </p>
        <p>
          {isEn
            ? "So we built CVAI. A place where any person in Mexico can create a professional CV for free, in Spanish, in minutes — with templates the filters can read, a free checker to see what to improve, and AI that helps you write your real experience with clarity, never inventing it."
            : "Por eso construimos CVAI. Un lugar donde cualquier persona en México puede crear un CV profesional gratis, en español y en minutos, con plantillas que los filtros sí pueden leer, un verificador gratuito para saber qué mejorar, y una IA que te ayuda a escribir tu experiencia real con claridad, sin inventarla jamás."}
        </p>
        <p>
          {isEn
            ? "The best moment for us is simple: when someone downloads their CV, looks at it, and thinks, \"this finally looks like me.\" That is the smile we work for."
            : "El mejor momento para nosotros es simple: cuando alguien descarga su CV, lo mira y piensa: «esto por fin se parece a mí». Por esa sonrisa trabajamos."}
        </p>
      </section>

      {/* What we do */}
      <section id={isEn ? "what-we-do" : "que-hacemos"} className="space-y-4">
        <h2 className="text-xl md:text-2xl font-bold font-display text-foreground flex items-center gap-2">
          <Wrench className="h-5 w-5 text-primary" />
          {isEn ? "What We Do" : "Qué hacemos"}
        </h2>
        <div className="space-y-3">
          {whatWeDo.map(([title, desc]) => (
            <div key={title} className="rounded-lg border border-border/80 p-3 bg-secondary/20">
              <h3 className="font-semibold text-sm text-foreground">{title}</h3>
              <p className="text-xs text-muted-foreground mt-0.5">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Why people choose us */}
      <section id={isEn ? "why-people-choose-us" : "por-que-nos-eligen"} className="space-y-4">
        <h2 className="text-xl md:text-2xl font-bold font-display text-foreground flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-primary" />
          {isEn ? "Why People Choose Us" : "Por qué la gente nos elige"}
        </h2>
        <ul className="space-y-2">
          {whyUs.map((item) => (
            <li key={item} className="flex items-start gap-2 text-sm">
              <CheckCircle2 className="h-4 w-4 text-primary mt-0.5 shrink-0" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Our promise */}
      <section id={isEn ? "our-promise" : "nuestra-promesa"} className="space-y-4">
        <h2 className="text-xl md:text-2xl font-bold font-display text-foreground flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-primary" />
          {isEn ? "Our Promise" : "Nuestra promesa"}
        </h2>
        <p>
          {isEn
            ? "We promise three things. Your data is yours: we will never sell it. Our prices will stay clear, in pesos, with no surprises. And we will keep improving CVAI, listening to the people who use it every day."
            : "Te prometemos tres cosas. Tus datos son tuyos: nunca los venderemos. Nuestros precios serán claros, en pesos y sin sorpresas. Y seguiremos mejorando CVAI, escuchando a las personas que lo usan cada día."}
        </p>
        <p className="text-xs text-muted-foreground">
          {isEn
            ? `${cfg.brandName} (${cfg.companyName}) is an independent private platform developed and operated by fkdigitalmedia. It is not affiliated with any government entity, university or third-party job portal.`
            : `${cfg.brandName} (${cfg.companyName}) es una plataforma privada e independiente, desarrollada y operada por fkdigitalmedia. No forma parte de ninguna dependencia de gobierno, universidad ni bolsa de trabajo de terceros.`}
        </p>
      </section>

      {/* Thank you */}
      <section id={isEn ? "thank-you" : "gracias"} className="space-y-4">
        <h2 className="text-xl md:text-2xl font-bold font-display text-foreground flex items-center gap-2">
          <Heart className="h-5 w-5 text-primary" />
          {isEn ? "Thank You" : "Gracias"}
        </h2>
        <p>
          {isEn
            ? "Thank you for trusting us with something as important as your next opportunity. Wherever you are in your job search, we are rooting for you."
            : "Gracias por confiar en nosotros para algo tan importante como tu próxima oportunidad. Estés donde estés en tu búsqueda de empleo, estamos de tu lado."}
        </p>
        <div className="pt-2 flex flex-wrap items-center gap-4">
          <Link to="/plantillas">
            <Button className="gap-2">
              <span>{isEn ? "Create my CV for free" : "Crea tu CV gratis"}</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
          <Link to="/ats-checker" className="text-sm font-medium text-primary hover:underline">
            {isEn ? "Or check your current CV for free" : "O verifica tu CV actual gratis"}
          </Link>
        </div>
      </section>
    </LegalPageLayout>
  );
}
