import { trpc } from "@/lib/trpc";
import { MIN_PASSWORD_LENGTH } from "@shared/const";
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

  return <main className="login-screen">
    <header><h1>{registering ? "Ouvrez votre comptoir." : "La boutique, bien tenue."}</h1></header>
    <form className="login-card" onSubmit={submit}>
      <h2>{registering ? "Créez votre compte" : "Connectez-vous"}</h2>
      {registering && <label className="field">Votre nom<input id="name" autoComplete="name" required maxLength={120} value={name} onChange={event => setName(event.target.value)} /></label>}
      <label className="field">Adresse e-mail<input id="email" type="email" autoComplete="email" required maxLength={320} value={email} onChange={event => setEmail(event.target.value)} /></label>
      <label className="field">Mot de passe<input id="password" type="password" autoComplete={registering ? "new-password" : "current-password"} required minLength={registering ? MIN_PASSWORD_LENGTH : undefined} maxLength={200} value={password} onChange={event => setPassword(event.target.value)} />{registering && <small>{MIN_PASSWORD_LENGTH} caractères minimum</small>}</label>
      <button className="button button-primary full" disabled={pending}>{pending ? "Un instant…" : registering ? "Créer mon compte" : "Se connecter"}</button>
      <button type="button" className="text-button" onClick={() => setRegistering(value => !value)}>{registering ? "J’ai déjà un compte" : "Créer un compte"}</button>
    </form>
  </main>;
}
