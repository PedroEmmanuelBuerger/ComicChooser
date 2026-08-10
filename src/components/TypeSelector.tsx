import { COMIC_TYPE_OPTIONS } from "@/data/comic-types";
import { Button } from "@/components/ui/button";
import type { ComicTypeOption } from "@/types/comic-type";
import type { ComicPublisher } from "@/types/publisher";

interface TypeSelectorProps {
  selectedPublisher: ComicPublisher;
  selectedType: ComicTypeOption | null;
  onBack: () => void;
  onSelect: (option: ComicTypeOption) => void;
}

export function TypeSelector({
  selectedPublisher,
  selectedType,
  onBack,
  onSelect,
}: TypeSelectorProps) {
  return (
    <section className="mx-auto flex min-h-screen w-full max-w-4xl flex-col gap-6 px-6 py-10">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold">Escolha o tipo</h1>
          <p className="text-muted-foreground">
            Editora: {selectedPublisher.name}
          </p>
        </div>
        <Button variant="outline" onClick={onBack}>
          Voltar
        </Button>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {COMIC_TYPE_OPTIONS.map((option) => {
          const selected = selectedType?.id === option.id;

          return (
            <button
              key={option.id}
              type="button"
              onClick={() => {
                onSelect(option);
              }}
              className="rounded-xl border border-border bg-card/70 px-4 py-5 text-left transition hover:bg-accent/50"
              style={{
                boxShadow: selected
                  ? `0 0 0 1px ${selectedPublisher.accent}`
                  : undefined,
              }}
            >
              <p className="font-medium">{option.name}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {option.description}
              </p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
