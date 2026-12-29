import { trpc } from "@/lib/trpc";
import { MIN_PASSWORD_LENGTH } from "@shared/const";
import { HardHat } from "lucide-react";
import { FormEvent, useState } from "react";
import { toast } from "sonner";

export default function LoginScreen() {
  const [registering, setRegistering] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const options = {
    // Recharge tout pour repartir d'un cache vide avec le nouveau compte.
    onSuccess: () => window.location.assign("/"),
    onError: (error: { message: string }) => toast.error(error.message),
  };
  const login = trpc.auth.login.useMutation(options);
  const register = trpc.auth.register.useMutation(options);
  const pending = login.isPending || register.isPending;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!registering) return login.mutate({ email, password });
    if (name.trim().length < 2) return toast.error("Saisissez votre nom.");
    register.mutate({ name, email, password });
  };

  return <main className="login-screen"><form className="login-card" onSubmit={submit}>
    <div className="brand-mark large"><HardHat size={27} /></div>
    <p className="eyebrow">GESTION QUINCAILLERIE</p>
    <h1>{registering ? "Créez votre compte" : "La boutique, bien tenue."}</h1>
    <p className="muted">{registering ? "Vous créerez ensuite votre boutique." : "Connectez-vous pour gérer votre stock, vos ventes et vos inventaires."}</p>
    {registering && <><label className="field-label" htmlFor="name">Votre nom</label><input id="name" className="input" autoComplete="name" required maxLength={120} value={name} onChange={event => setName(event.target.value)} /></>}
    <label className="field-label" htmlFor="email">Adresse e-mail</label>
    <input id="email" className="input" type="email" autoComplete="email" required maxLength={320} value={email} onChange={event => setEmail(event.target.value)} />
    <label className="field-label" htmlFor="password">Mot de passe{registering && ` (${MIN_PASSWORD_LENGTH} caractères minimum)`}</label>
    <input id="password" className="input" type="password" autoComplete={registering ? "new-password" : "current-password"} required minLength={registering ? MIN_PASSWORD_LENGTH : undefined} maxLength={200} value={password} onChange={event => setPassword(event.target.value)} />
    <button className="button button-primary full" disabled={pending}>{pending ? "Un instant…" : registering ? "Créer mon compte" : "Se connecter"}</button>
    <button type="button" className="text-button" onClick={() => setRegistering(value => !value)}>{registering ? "J’ai déjà un compte" : "Créer un compte"}</button>
  </form></main>;
}
