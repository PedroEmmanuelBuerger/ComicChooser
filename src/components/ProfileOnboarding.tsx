import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { CreateProfileInput } from "@/types/profile";

interface ProfileOnboardingProps {
  submitting: boolean;
  onComplete: (input: CreateProfileInput) => Promise<void>;
}

export function ProfileOnboarding({
  submitting,
  onComplete,
}: ProfileOnboardingProps) {
  const [name, setName] = useState("");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/95 px-6 backdrop-blur-sm">
      <form
        className="w-full max-w-md rounded-2xl border border-border bg-card p-8 shadow-xl"
        onSubmit={(event) => {
          event.preventDefault();
          const trimmed = name.trim();

          if (!trimmed || submitting) {
            return;
          }

          void onComplete({ name: trimmed });
        }}
      >
        <p className="font-display text-3xl font-bold">ComicChooser</p>
        <p className="mt-2 text-muted-foreground">
          Crie seu perfil local para começar.
        </p>

        <label className="mt-6 block text-sm font-medium" htmlFor="profile-name">
          Nome
        </label>
        <input
          id="profile-name"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
          }}
          className="mt-2 h-11 w-full rounded-md border border-input bg-background px-3 text-sm outline-none ring-ring focus:ring-2"
          placeholder="Seu nome"
          autoFocus
        />

        <Button
          type="submit"
          className="mt-6 w-full"
          disabled={submitting || name.trim().length === 0}
        >
          Continuar
        </Button>
      </form>
    </div>
  );
}
