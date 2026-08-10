import { getGenresForComicType } from "@/data/genres";
import { Button } from "@/components/ui/button";
import { SURPRISE_GENRE, type GenreSelection } from "@/types/genre";
import type { ComicTypeOption } from "@/types/comic-type";
import type { ComicPublisher } from "@/types/publisher";

interface GenreSelectorProps {
  selectedPublisher: ComicPublisher;
  selectedType: ComicTypeOption;
  selectedGenre: GenreSelection | null;
  onBack: () => void;
  onSelect: (genre: GenreSelection) => void;
}

export function GenreSelector({
  selectedPublisher,
  selectedType,
  selectedGenre,
  onBack,
  onSelect,
}: GenreSelectorProps) {
  const genres = getGenresForComicType(selectedType.id);

  return (
    <section className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 px-6 py-10">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold">Escolha o gênero</h1>
          <p className="text-muted-foreground">
            {selectedPublisher.name} · {selectedType.name}
          </p>
        </div>
        <Button variant="outline" onClick={onBack}>
          Voltar
        </Button>
      </div>

      <button
        type="button"
        onClick={() => {
          onSelect(SURPRISE_GENRE);
        }}
        className="surprise-card relative overflow-hidden rounded-xl px-4 py-5 text-left"
      >
        <span className="surprise-card__glow" />
        <span className="surprise-card__shimmer" />
        <p className="relative font-medium">{SURPRISE_GENRE.name}</p>
        <p className="relative mt-1 text-sm text-muted-foreground">
          Ignora gênero e prioriza descoberta.
        </p>
      </button>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
        {genres.map((genre) => {
          const selected = selectedGenre?.id === genre.id;

          return (
            <button
              key={genre.id}
              type="button"
              onClick={() => {
                onSelect(genre);
              }}
              className="rounded-xl border border-border bg-card/70 px-4 py-4 text-left transition hover:bg-accent/50"
              style={{
                boxShadow: selected
                  ? `0 0 0 1px ${selectedPublisher.accent}`
                  : undefined,
              }}
            >
              <p className="font-medium">{genre.name}</p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
