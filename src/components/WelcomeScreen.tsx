import { Button } from "@/components/ui/button";

interface WelcomeScreenProps {
  onStart: () => void;
}

export function WelcomeScreen({ onStart }: WelcomeScreenProps) {
  return (
    <section className="flex min-h-screen flex-col items-center justify-center gap-6 px-6 text-center">
      <p className="font-display text-5xl font-bold tracking-tight">ComicChooser</p>
      <p className="max-w-md text-muted-foreground">
        Descubra quadrinhos, monte sua biblioteca e receba recomendações
        personalizadas.
      </p>
      <Button size="lg" onClick={onStart}>
        Começar
      </Button>
    </section>
  );
}
