import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { ArrowLeft, Loader2, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/app/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Pokeball } from "@/components/app/pokeball";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Entrar · PokéScan TCG" },
      { name: "description", content: "Inicia sesión o crea tu cuenta de entrenador para sincronizar tus cartas." },
      { property: "og:title", content: "Entrar — PokéScan TCG" },
      { property: "og:description", content: "Crea tu cuenta de entrenador y sincroniza tu colección." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

const signUpSchema = z.object({
  trainer: z.string().trim().min(2, "Tu nombre de entrenador debe tener al menos 2 caracteres").max(40, "Máximo 40 caracteres"),
  email: z.string().trim().email("Correo no válido").max(255),
  password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres").max(72),
});
const signInSchema = signUpSchema.pick({ email: true, password: true });

function AuthPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [trainer, setTrainer] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (user) navigate({ to: "/" });
  }, [user, navigate]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "signup") {
        const parsed = signUpSchema.safeParse({ trainer, email, password });
        if (!parsed.success) return void toast.error(parsed.error.issues[0]?.message ?? "Revisa los datos");
        const { data, error } = await supabase.auth.signUp({
          email: parsed.data.email,
          password: parsed.data.password,
          options: { emailRedirectTo: window.location.origin, data: { trainer_name: parsed.data.trainer } },
        });
        if (error) return void toast.error(error.message.includes("registered") ? "Ese correo ya tiene cuenta. Inicia sesión." : "No pudimos crear la cuenta.");
        if (!data.session) setSent(true);
      } else {
        const parsed = signInSchema.safeParse({ email, password });
        if (!parsed.success) return void toast.error(parsed.error.issues[0]?.message ?? "Revisa los datos");
        const { error } = await supabase.auth.signInWithPassword(parsed.data);
        if (error) return void toast.error(error.message.includes("confirm") ? "Confirma tu correo antes de entrar." : "Correo o contraseña incorrectos.");
        toast.success("¡Bienvenido de vuelta, entrenador!");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="px-5 pt-6">
      <Link to="/ajustes" className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold">
        <ArrowLeft className="size-3.5" /> Volver
      </Link>
      <div className="mx-auto mt-8 max-w-sm">
        <div className="flex flex-col items-center text-center">
          <Pokeball className="animate-float size-16" />
          <h1 className="mt-4 text-3xl font-bold">{mode === "signin" ? "Bienvenido, entrenador" : "Crea tu cuenta"}</h1>
          <p className="mt-2 text-sm text-muted-foreground">Sincroniza tu historial y colecciones en todos tus dispositivos.</p>
        </div>

        {sent ? (
          <div className="glass specular mt-8 rounded-3xl p-6 text-center">
            <MailCheck className="mx-auto size-10 text-success" />
            <p className="mt-3 font-semibold">Revisa tu correo</p>
            <p className="mt-1 text-sm text-muted-foreground">Te enviamos un enlace a {email} para confirmar tu cuenta.</p>
            <Button variant="glass" className="mt-4" onClick={() => { setSent(false); setMode("signin"); }}>
              Ya confirmé, iniciar sesión
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} className="glass specular mt-8 space-y-4 rounded-3xl p-5">
            <div className="flex rounded-full bg-secondary p-1">
              {(["signin", "signup"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={cn("flex-1 rounded-full py-2 text-sm font-bold transition-all", mode === m ? "glass-strong" : "text-muted-foreground")}
                >
                  {m === "signin" ? "Iniciar sesión" : "Registrarme"}
                </button>
              ))}
            </div>
            {mode === "signup" && (
              <div className="space-y-1.5">
                <Label htmlFor="trainer">Nombre de entrenador</Label>
                <Input id="trainer" value={trainer} onChange={(e) => setTrainer(e.target.value)} placeholder="Ash Ketchum" maxLength={40} autoComplete="nickname" />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="email">Correo</Label>
              <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tu@correo.com" autoComplete="email" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Contraseña</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 8 caracteres"
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
              />
            </div>
            <Button type="submit" variant="hero" size="lg" className="w-full" disabled={busy}>
              {busy && <Loader2 className="animate-spin" />}
              {mode === "signin" ? "Entrar" : "Crear cuenta"}
            </Button>
          </form>
        )}
        <p className="mt-4 text-center text-xs text-muted-foreground">
          ¿Solo quieres probar?{" "}
          <Link to="/" className="font-semibold text-foreground underline-offset-4 hover:underline">
            Continúa en Modo Invitado
          </Link>
        </p>
      </div>
    </div>
  );
}
