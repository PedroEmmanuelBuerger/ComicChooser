import { COMIC_PUBLISHERS } from "@/data/publishers";
import { Button } from "@/components/ui/button";
import type { ComicPublisher } from "@/types/publisher";

interface PublisherSelectorProps {
  selectedPublisher: ComicPublisher | null;
  onBack: () => void;
  onSelect: (publisher: ComicPublisher) => void;
}

export function PublisherSelector({
  selectedPublisher,
  onBack,
  onSelect,
}: PublisherSelectorProps) {
  return (
    <section className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 px-6 py-10">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold">Escolha a editora</h1>
          <p className="text-muted-foreground">
            Selecione uma editora para começar a recomendação.
          </p>
        </div>
        <Button variant="outline" onClick={onBack}>
          Voltar
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
        {COMIC_PUBLISHERS.map((publisher) => {
          const selected = selectedPublisher?.id === publisher.id;

          return (
            <button
              key={publisher.id}
              type="button"
              onClick={() => {
                onSelect(publisher);
              }}
              className="rounded-xl border border-border bg-card/70 px-4 py-5 text-left transition hover:bg-accent/50"
              style={{
                boxShadow: selected
                  ? `0 0 0 1px ${publisher.accent}`
                  : undefined,
              }}
            >
              <p className="font-medium">{publisher.name}</p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
