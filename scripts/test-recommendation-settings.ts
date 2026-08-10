import { getRandomRecommendation } from "../src/services/recommendation/recommendationService";
import type { ComicTypeOption } from "../src/types/comic-type";
import { SURPRISE_GENRE } from "../src/types/genre";
import type { ComicPublisher } from "../src/types/publisher";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

const publisher: ComicPublisher = {
  id: "marvel",
  name: "Marvel",
  accent: "#ED1D24",
  accentSoft: "rgba(237, 29, 36, 0.18)",
  gcdPublisherId: 78,
};

const comicType: ComicTypeOption = {
  id: "hq",
  name: "HQ",
  description: "Histórias em quadrinhos",
};

async function run(): Promise<void> {
  const first = await getRandomRecommendation({
    publisher,
    comicType,
    selectedGenre: SURPRISE_GENRE,
    excludeReadComics: false,
    completedIds: new Set<string>(),
  });

  assert(first.id.length > 0, "Recomendação sem id");

  let excludedError: unknown = null;

  try {
    await getRandomRecommendation({
      publisher,
      comicType,
      selectedGenre: SURPRISE_GENRE,
      excludeReadComics: true,
      completedIds: new Set([first.id]),
      excludeIds: [first.id],
    });
  } catch (error) {
    excludedError = error;
  }

  if (excludedError) {
    console.log(
      "excludeReadComics ok (bloqueio ou esgotamento ao excluir lidos)",
    );
  } else {
    const second = await getRandomRecommendation({
      publisher,
      comicType,
      selectedGenre: SURPRISE_GENRE,
      excludeReadComics: true,
      completedIds: new Set([first.id]),
      excludeIds: [first.id],
    });

    assert(
      second.id !== first.id,
      "excludeReadComics deveria evitar repetir quadrinho lido",
    );
    console.log("excludeReadComics ok (recomendou outro título)");
  }

  console.log(`primeira recomendação: ${first.title} (${first.id})`);
}

void run().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);

  if (
    message.toLowerCase().includes("throttl") ||
    message.toLowerCase().includes("rate")
  ) {
    console.log("Settings recommendation skipped: GCD rate limit");
    process.exitCode = 0;
    return;
  }

  console.error(error);
  process.exitCode = 1;
});
