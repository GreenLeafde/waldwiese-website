"use client";

import { useActionState } from "react";
import { loginAction, type LoginState } from "@/app/actions/admin";
import { feld, knopf } from "@/components/admin/crm/stil";

const INITIAL: LoginState = { error: "" };
const label = "mb-1.5 block text-sm font-medium text-waldgruen";

export function LoginForm() {
  const [state, formAction, pending] = useActionState(loginAction, INITIAL);

  return (
    <form action={formAction} className="space-y-5">
      <div>
        <label htmlFor="email" className={label}>
          E-Mail
        </label>
        <input id="email" name="email" type="email" autoFocus autoComplete="username" className={`${feld} py-2.5`} />
      </div>
      <div>
        <label htmlFor="password" className={label}>
          Passwort
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          autoComplete="current-password"
          className={`${feld} py-2.5`}
        />
      </div>

      {state.error && (
        <p role="alert" className="text-sm text-tonwarm-dark">
          {state.error}
        </p>
      )}

      <button type="submit" disabled={pending} className={`${knopf} w-full py-2.5`}>
        {pending ? "Moment …" : "Anmelden"}
      </button>
      <p className="text-xs leading-relaxed text-waldgruen/50">
        Noch kein eigener Zugang? Dann das E-Mail-Feld leer lassen und das gemeinsame Team-Passwort eingeben.
      </p>
    </form>
  );
}
