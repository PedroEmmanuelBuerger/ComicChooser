import {
  getAppSettings,
  updateAppSettings,
} from "../src/services/settingsService";
import {
  DEFAULT_APP_SETTINGS,
  mergeAppSettings,
} from "../src/types/settings";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

async function run(): Promise<void> {
  const initial = await getAppSettings();
  assert(
    typeof initial.excludeReadComics === "boolean",
    "excludeReadComics deve ser boolean",
  );

  const disabled = await updateAppSettings({ excludeReadComics: false });
  assert(!disabled.excludeReadComics, "Falha ao desativar excludeReadComics");

  const reloadedDisabled = await getAppSettings();
  assert(
    !reloadedDisabled.excludeReadComics,
    "excludeReadComics desativado não persistiu",
  );

  const enabled = await updateAppSettings({ excludeReadComics: true });
  assert(enabled.excludeReadComics, "Falha ao ativar excludeReadComics");

  const reloadedEnabled = await getAppSettings();
  assert(
    reloadedEnabled.excludeReadComics,
    "excludeReadComics ativado não persistiu",
  );

  const migrated = mergeAppSettings({ excludeCompleted: false });
  assert(
    !migrated.excludeReadComics,
    "mergeAppSettings deve migrar excludeCompleted -> excludeReadComics",
  );

  const migratedEnabled = mergeAppSettings({ excludeCompleted: true });
  assert(
    migratedEnabled.excludeReadComics,
    "mergeAppSettings deve respeitar excludeCompleted true",
  );

  assert(
    DEFAULT_APP_SETTINGS.excludeReadComics,
    "Padrão de excludeReadComics deve ser true",
  );

  console.log("Settings ok");
  console.log(`excludeReadComics: ${String(reloadedEnabled.excludeReadComics)}`);
}

void run().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
