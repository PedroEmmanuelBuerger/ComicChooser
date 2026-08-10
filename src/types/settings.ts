export interface AppSettings {
  excludeReadComics: boolean;
  considerPreferences: boolean;
}

export interface FutureAppSettings extends AppSettings {
  preferHighUserRatings: boolean;
  hideLowRated: boolean;
  preferFavoriteGenres: boolean;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  excludeReadComics: true,
  considerPreferences: false,
};

export const DEFAULT_FUTURE_APP_SETTINGS: FutureAppSettings = {
  ...DEFAULT_APP_SETTINGS,
  preferHighUserRatings: false,
  hideLowRated: false,
  preferFavoriteGenres: false,
};

type LegacySettings = Partial<AppSettings> & {
  excludeCompleted?: boolean;
};

export function mergeAppSettings(
  partial: LegacySettings | null | undefined,
): AppSettings {
  const source = partial ?? {};

  return {
    excludeReadComics:
      source.excludeReadComics ??
      source.excludeCompleted ??
      DEFAULT_APP_SETTINGS.excludeReadComics,
    considerPreferences:
      source.considerPreferences ?? DEFAULT_APP_SETTINGS.considerPreferences,
  };
}
