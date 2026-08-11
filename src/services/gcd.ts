import axios, {
  AxiosError,
  type AxiosAdapter,
  type AxiosInstance,
} from "axios";
import { logError, logInfo } from "@/services/loggerService";
import type {
  GcdIssue,
  GcdPaginatedResponse,
  GcdPublisher,
  GcdSeries,
  GcdSeriesOverviewItem,
  GcdStory,
} from "@/types/gcd";

const DEFAULT_BASE_URL = "https://www.comics.org/api";
const DEFAULT_TIMEOUT_MS = 15_000;

export class GcdServiceError extends Error {
  readonly statusCode: number | undefined;
  readonly code: string | undefined;

  constructor(
    message: string,
    options?: {
      statusCode?: number;
      code?: string;
      cause?: unknown;
    },
  ) {
    super(message, { cause: options?.cause });
    this.name = "GcdServiceError";
    this.statusCode = options?.statusCode;
    this.code = options?.code;
  }
}

interface GcdPublisherDto {
  api_url: string;
  name: string;
  country: string;
  year_began: number | null;
  year_ended: number | null;
  notes: string;
}

interface GcdSeriesDto {
  api_url: string;
  name: string;
  country: string;
  language: string;
  active_issues: string[];
  issue_descriptors: string[];
  publishing_format: string;
  notes: string;
  year_began: number | null;
  year_ended: number | null;
  publisher: string;
}

interface GcdStoryDto {
  type: string;
  title: string;
  feature: string;
  sequence_number: number;
  page_count: string;
  genre: string;
  synopsis: string;
  characters: string;
  script?: string;
  pencils?: string;
  inks?: string;
  colors?: string;
  letters?: string;
  editing?: string;
}

interface GcdSeriesOverviewItemDto {
  issue_id: number;
  descriptor: string;
  number: string;
  publication_date: string;
  key_date: string;
  cover_url: string;
  longest_story: GcdStoryDto | null;
}

interface GcdIssueDto {
  api_url: string;
  series_name: string;
  descriptor: string;
  number: string;
  title: string;
  publication_date: string;
  key_date: string;
  page_count: string;
  editing: string;
  indicia_publisher: string;
  notes: string;
  rating: string;
  cover: string | null;
  series: string;
  story_set: GcdStoryDto[];
}

interface GcdPaginatedDto<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

function resolveBaseUrl(): string {
  const configured = import.meta.env.VITE_GCD_BASE_URL as string | undefined;

  if (configured && configured.trim().length > 0) {
    return configured.trim().replace(/\/$/, "");
  }

  return DEFAULT_BASE_URL;
}

function extractIdFromApiUrl(apiUrl: string): number | null {
  const match = /\/(\d+)\/?$/.exec(apiUrl);

  if (!match?.[1]) {
    return null;
  }

  const id = Number(match[1]);
  return Number.isFinite(id) ? id : null;
}

function parseOptionalNumber(value: string | null | undefined): number | null {
  if (!value || value.trim().length === 0) {
    return null;
  }

  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function creditText(value: string | undefined): string {
  if (!value || value.trim().length === 0 || value.trim().toLowerCase() === "none") {
    return "";
  }

  return value.trim();
}

function mapStory(dto: GcdStoryDto): GcdStory {
  return {
    type: dto.type,
    title: dto.title,
    feature: dto.feature,
    sequenceNumber: dto.sequence_number,
    pageCount: parseOptionalNumber(dto.page_count),
    genre: dto.genre,
    synopsis: dto.synopsis,
    characters: dto.characters,
    script: creditText(dto.script),
    pencils: creditText(dto.pencils),
    inks: creditText(dto.inks),
    colors: creditText(dto.colors),
    letters: creditText(dto.letters),
    editing: creditText(dto.editing),
  };
}

export function normalizeGcdCoverUrl(
  raw: string | null | undefined,
): string {
  if (typeof raw !== "string") {
    return "";
  }

  const trimmed = raw.trim();

  if (trimmed.length === 0) {
    return "";
  }

  const collapsed = trimmed.replace(/([^:]\/)\/+/g, "$1");

  try {
    const url = new URL(collapsed);

    if (/^files[13]\.comics\.org$/i.test(url.hostname)) {
      url.hostname = "files2.comics.org";
    }

    return url.toString();
  } catch {
    return collapsed.replace(
      /^https?:\/\/files[13]\.comics\.org/i,
      "https://files2.comics.org",
    );
  }
}

export function getGcdCoverUrlCandidates(
  raw: string | null | undefined,
): string[] {
  const normalized = normalizeGcdCoverUrl(raw);

  if (normalized.length === 0) {
    return [];
  }

  const hosts = ["files2.comics.org", "files3.comics.org", "files1.comics.org"];
  const candidates = new Set<string>([normalized]);

  try {
    const url = new URL(normalized);

    for (const host of hosts) {
      url.hostname = host;
      candidates.add(url.toString());
    }
  } catch {
    return [normalized];
  }

  return [...candidates];
}

function mapSeriesOverviewItem(
  dto: GcdSeriesOverviewItemDto,
): GcdSeriesOverviewItem {
  return {
    issueId: dto.issue_id,
    descriptor: dto.descriptor,
    number: dto.number,
    publicationDate: dto.publication_date,
    keyDate: dto.key_date,
    coverUrl: normalizeGcdCoverUrl(dto.cover_url),
    longestStory: dto.longest_story ? mapStory(dto.longest_story) : null,
  };
}

function mapPublisher(dto: GcdPublisherDto): GcdPublisher {
  const id = extractIdFromApiUrl(dto.api_url);

  if (id === null) {
    throw new GcdServiceError("Invalid GCD publisher payload.", {
      code: "INVALID_PAYLOAD",
    });
  }

  return {
    id,
    name: dto.name,
    country: dto.country,
    yearBegan: dto.year_began,
    yearEnded: dto.year_ended,
    notes: dto.notes,
    apiUrl: dto.api_url,
  };
}

function mapSeries(dto: GcdSeriesDto): GcdSeries {
  const id = extractIdFromApiUrl(dto.api_url);

  if (id === null) {
    throw new GcdServiceError("Invalid GCD series payload.", {
      code: "INVALID_PAYLOAD",
    });
  }

  return {
    id,
    name: dto.name,
    country: dto.country,
    language: dto.language,
    yearBegan: dto.year_began,
    yearEnded: dto.year_ended,
    publisherId: extractIdFromApiUrl(dto.publisher),
    publisherApiUrl: dto.publisher,
    activeIssueUrls: dto.active_issues,
    issueDescriptors: dto.issue_descriptors,
    publishingFormat: dto.publishing_format,
    notes: dto.notes,
    apiUrl: dto.api_url,
  };
}

function mapIssue(dto: GcdIssueDto): GcdIssue {
  const id = extractIdFromApiUrl(dto.api_url);

  if (id === null) {
    throw new GcdServiceError("Invalid GCD issue payload.", {
      code: "INVALID_PAYLOAD",
    });
  }

  return {
    id,
    seriesName: dto.series_name,
    number: dto.number,
    descriptor: dto.descriptor,
    title: dto.title,
    publicationDate: dto.publication_date,
    keyDate: dto.key_date,
    pageCount: parseOptionalNumber(dto.page_count),
    editing: dto.editing,
    indiciaPublisher: dto.indicia_publisher,
    notes: dto.notes,
    ageRating: dto.rating,
    coverUrl: normalizeGcdCoverUrl(dto.cover),
    seriesId: extractIdFromApiUrl(dto.series),
    seriesApiUrl: dto.series,
    storySet: dto.story_set.map(mapStory),
    apiUrl: dto.api_url,
  };
}

function hasElectronGcdProxy(): boolean {
  return (
    typeof window !== "undefined" &&
    Boolean(window.electronAPI?.gcdRequest) &&
    Boolean(window.electronAPI?.cancelGcdRequest)
  );
}

function createRequestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `gcd-${String(Date.now())}-${String(Math.random()).slice(2)}`;
}

function toProxyParams(
  params: unknown,
): Record<string, string | number | boolean | null | undefined> | undefined {
  if (!params || typeof params !== "object") {
    return undefined;
  }

  const result: Record<string, string | number | boolean | null | undefined> =
    {};

  for (const [key, rawValue] of Object.entries(params)) {
    const value: unknown = rawValue;

    if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean" ||
      value === null ||
      value === undefined
    ) {
      result[key] = value;
    }
  }

  return result;
}

const electronGcdAdapter: AxiosAdapter = async (config) => {
  const api = window.electronAPI;

  if (!api) {
    throw new AxiosError(
      "Electron GCD proxy unavailable.",
      "ERR_NETWORK",
      config,
    );
  }
  const requestId = createRequestId();
  const signal = config.signal;
  const onAbort = (): void => {
    void api.cancelGcdRequest(requestId);
  };

  if (signal?.aborted) {
    throw new AxiosError("canceled", "ERR_CANCELED", config);
  }

  if (signal?.addEventListener) {
    signal.addEventListener("abort", onAbort);
  }

  try {
    const params = toProxyParams(config.params);
    const result = await api.gcdRequest({
      requestId,
      method: (config.method ?? "GET").toUpperCase(),
      path: config.url ?? "/",
      baseURL: config.baseURL ?? resolveBaseUrl(),
      timeoutMs:
        typeof config.timeout === "number" ? config.timeout : DEFAULT_TIMEOUT_MS,
      ...(params ? { params } : {}),
    });

    if (!result.ok) {
      throw new AxiosError(
        result.message,
        result.canceled ? "ERR_CANCELED" : (result.code ?? "ERR_NETWORK"),
        config,
        undefined,
        result.statusCode !== undefined
          ? {
              data: result.data,
              status: result.statusCode,
              statusText: result.message,
              headers: {},
              config,
            }
          : undefined,
      );
    }

    if (result.status >= 400) {
      throw new AxiosError(
        `Request failed with status code ${String(result.status)}`,
        AxiosError.ERR_BAD_RESPONSE,
        config,
        undefined,
        {
          data: result.data,
          status: result.status,
          statusText: result.statusText,
          headers: result.headers,
          config,
        },
      );
    }

    return {
      data: result.data,
      status: result.status,
      statusText: result.statusText,
      headers: result.headers,
      config,
      request: { requestId },
    };
  } finally {
    if (signal?.removeEventListener) {
      signal.removeEventListener("abort", onAbort);
    }
  }
};

function createClient(): AxiosInstance {
  const useProxy = hasElectronGcdProxy();
  const client = axios.create({
    baseURL: resolveBaseUrl(),
    timeout: DEFAULT_TIMEOUT_MS,
    headers: {
      Accept: "application/json",
    },
    ...(useProxy ? { adapter: electronGcdAdapter } : {}),
  });

  client.interceptors.request.use((config) => {
    const method = (config.method ?? "get").toUpperCase();
    const url = `${config.baseURL ?? ""}${config.url ?? ""}`;
    const params: unknown = config.params ?? null;
    logInfo("gcd", "Request", {
      method,
      url,
      params,
      via: useProxy ? "electron-proxy" : "direct",
    });
    return config;
  });

  client.interceptors.response.use(
    (response) => {
      logInfo("gcd", "Response", {
        status: response.status,
        url: response.config.url ?? null,
        method: (response.config.method ?? "get").toUpperCase(),
      });
      return response;
    },
    (error: unknown) => {
      if (error instanceof AxiosError) {
        const data: unknown = error.response?.data ?? null;
        logError("gcd", "Request failed", {
          message: error.message,
          code: error.code ?? null,
          status: error.response?.status ?? null,
          url: error.config?.url ?? null,
          data,
        });
        return Promise.reject(error);
      }

      const normalized =
        error instanceof Error ? error : new Error(String(error));
      logError("gcd", "Request failed", {
        name: normalized.name,
        message: normalized.message,
      });
      return Promise.reject(normalized);
    },
  );

  logInfo("gcd", "Client criado", {
    baseURL: resolveBaseUrl(),
    via: useProxy ? "electron-proxy" : "direct",
  });
  return client;
}

export const gcdClient = createClient();

function readDetail(data: unknown): string | undefined {
  if (
    typeof data === "object" &&
    data !== null &&
    "detail" in data &&
    typeof data.detail === "string"
  ) {
    return data.detail;
  }

  return undefined;
}

function assertNotThrottled(data: unknown): void {
  const detail = readDetail(data);

  if (!detail) {
    return;
  }

  const normalized = detail.toLowerCase();

  if (normalized.includes("throttl") || normalized.includes("rate")) {
    throw new GcdServiceError(detail, {
      code: "RATE_LIMIT",
      statusCode: 429,
    });
  }

  throw new GcdServiceError(detail, { code: "NETWORK_ERROR" });
}

function toServiceError(error: unknown): GcdServiceError {
  if (error instanceof GcdServiceError) {
    return error;
  }

  if (error instanceof AxiosError) {
    const statusCode = error.response?.status;
    const responseData: unknown = error.response?.data;
    const detail = readDetail(responseData);

    if (
      statusCode === 429 ||
      (detail && detail.toLowerCase().includes("throttl"))
    ) {
      return new GcdServiceError(detail ?? "GCD rate limit exceeded.", {
        statusCode: 429,
        code: "RATE_LIMIT",
        cause: error,
      });
    }

    return new GcdServiceError(
      detail ?? (error.message || "GCD request failed."),
      {
        ...(statusCode !== undefined ? { statusCode } : {}),
        code: error.code === "ECONNABORTED" ? "TIMEOUT" : "NETWORK_ERROR",
        cause: error,
      },
    );
  }

  return new GcdServiceError("Unexpected GCD error.", {
    code: "UNKNOWN",
    cause: error,
  });
}

export function extractIssueIdFromApiUrl(apiUrl: string): number | null {
  return extractIdFromApiUrl(apiUrl);
}

function withSignal(signal?: AbortSignal): { signal: AbortSignal } | object {
  return signal ? { signal } : {};
}

export async function getPublisher(
  id: number,
  signal?: AbortSignal,
): Promise<GcdPublisher> {
  try {
    const { data } = await gcdClient.get<GcdPublisherDto>(
      `/publisher/${String(id)}/`,
      withSignal(signal),
    );
    assertNotThrottled(data);
    return mapPublisher(data);
  } catch (error) {
    throw toServiceError(error);
  }
}

export async function searchPublishers(
  name: string,
  page = 1,
  signal?: AbortSignal,
): Promise<GcdPaginatedResponse<GcdPublisher>> {
  try {
    const { data } = await gcdClient.get<GcdPaginatedDto<GcdPublisherDto>>(
      "/publisher/",
      {
        params: {
          name,
          page,
        },
        ...withSignal(signal),
      },
    );
    assertNotThrottled(data);

    return {
      count: data.count,
      next: data.next,
      previous: data.previous,
      results: data.results.map(mapPublisher),
    };
  } catch (error) {
    throw toServiceError(error);
  }
}

export async function searchSeries(params: {
  name?: string;
  publisher?: number;
  page?: number;
  signal?: AbortSignal;
}): Promise<GcdPaginatedResponse<GcdSeries>> {
  if (params.name && params.name.trim().length > 0) {
    return searchSeriesByName(params.name.trim(), params.page ?? 1, params.signal);
  }

  try {
    const { data } = await gcdClient.get<GcdPaginatedDto<GcdSeriesDto>>(
      "/series/",
      {
        params: {
          ...(params.publisher !== undefined
            ? { publisher: params.publisher }
            : {}),
          page: params.page ?? 1,
        },
        ...withSignal(params.signal),
      },
    );
    assertNotThrottled(data);

    return {
      count: data.count,
      next: data.next,
      previous: data.previous,
      results: data.results.map(mapSeries),
    };
  } catch (error) {
    throw toServiceError(error);
  }
}

export async function searchSeriesByName(
  name: string,
  page = 1,
  signal?: AbortSignal,
): Promise<GcdPaginatedResponse<GcdSeries>> {
  const trimmed = name.trim();

  if (trimmed.length === 0) {
    return { count: 0, next: null, previous: null, results: [] };
  }

  try {
    const encoded = encodeURIComponent(trimmed);
    const { data } = await gcdClient.get<GcdPaginatedDto<GcdSeriesDto>>(
      `/series/name/${encoded}/`,
      {
        params: { page },
        ...withSignal(signal),
      },
    );
    assertNotThrottled(data);

    return {
      count: data.count,
      next: data.next,
      previous: data.previous,
      results: data.results.map(mapSeries),
    };
  } catch (error) {
    throw toServiceError(error);
  }
}

export async function getSeriesOverview(
  seriesId: number,
  signal?: AbortSignal,
): Promise<GcdSeriesOverviewItem[]> {
  try {
    const { data } = await gcdClient.get<
      GcdPaginatedDto<GcdSeriesOverviewItemDto> | GcdSeriesOverviewItemDto[]
    >(`/series/${String(seriesId)}/overview/`, withSignal(signal));
    assertNotThrottled(data);

    if (Array.isArray(data)) {
      return data.map(mapSeriesOverviewItem);
    }

    return data.results.map(mapSeriesOverviewItem);
  } catch (error) {
    throw toServiceError(error);
  }
}

export async function getSeries(
  id: number,
  signal?: AbortSignal,
): Promise<GcdSeries> {
  try {
    const { data } = await gcdClient.get<GcdSeriesDto>(
      `/series/${String(id)}/`,
      withSignal(signal),
    );
    assertNotThrottled(data);
    return mapSeries(data);
  } catch (error) {
    throw toServiceError(error);
  }
}

export async function getIssue(
  id: number,
  signal?: AbortSignal,
): Promise<GcdIssue> {
  try {
    const { data } = await gcdClient.get<GcdIssueDto>(
      `/issue/${String(id)}/`,
      withSignal(signal),
    );
    assertNotThrottled(data);
    return mapIssue(data);
  } catch (error) {
    throw toServiceError(error);
  }
}

export function extractGenresFromIssue(issue: GcdIssue): string[] {
  const genres = new Set<string>();

  for (const story of issue.storySet) {
    for (const part of story.genre.split(";")) {
      const trimmed = part.trim();

      if (trimmed.length > 0) {
        genres.add(trimmed);
      }
    }
  }

  return [...genres];
}

export function extractCreatorsFromIssue(issue: GcdIssue): string[] {
  const creators = new Set<string>();

  function addCredits(value: string): void {
    for (const part of value.split(/[;,]/)) {
      const trimmed = part.trim();

      if (trimmed.length > 0 && trimmed.toLowerCase() !== "none") {
        creators.add(trimmed);
      }
    }
  }

  addCredits(issue.editing);

  for (const story of issue.storySet) {
    addCredits(story.script);
    addCredits(story.pencils);
    addCredits(story.inks);
    addCredits(story.colors);
    addCredits(story.letters);
    addCredits(story.editing);
  }

  return [...creators];
}

export function extractCharactersFromIssue(issue: GcdIssue): string[] {
  const characters = new Set<string>();

  for (const story of issue.storySet) {
    for (const part of story.characters.split(/[;,]/)) {
      const trimmed = part.trim();

      if (trimmed.length > 0) {
        characters.add(trimmed);
      }
    }
  }

  return [...characters];
}

export function extractCreatorsFromStory(story: GcdStory | null): string[] {
  if (!story) {
    return [];
  }

  const creators = new Set<string>();

  for (const value of [
    story.script,
    story.pencils,
    story.inks,
    story.colors,
    story.letters,
    story.editing,
  ]) {
    for (const part of value.split(/[;,]/)) {
      const trimmed = part.trim();

      if (trimmed.length > 0) {
        creators.add(trimmed);
      }
    }
  }

  return [...creators];
}

export function extractCharactersFromStory(story: GcdStory | null): string[] {
  if (!story) {
    return [];
  }

  return story.characters
    .split(/[;,]/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

export function extractGenresFromStory(story: GcdStory | null): string[] {
  if (!story) {
    return [];
  }

  return story.genre
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

export function buildIssueTitle(issue: GcdIssue): string {
  const series = issue.seriesName.trim();
  const number = issue.number.trim();
  const title = issue.title.trim();

  if (series.length > 0 && number.length > 0 && title.length > 0) {
    return `${series} #${number}: ${title}`;
  }

  if (series.length > 0 && number.length > 0) {
    return `${series} #${number}`;
  }

  if (title.length > 0) {
    return title;
  }

  return series.length > 0 ? series : `Issue ${String(issue.id)}`;
}

export function buildIssueDescription(issue: GcdIssue): string {
  const storySynopsis = issue.storySet
    .map((story) => story.synopsis.trim())
    .find((synopsis) => synopsis.length > 0);

  if (storySynopsis) {
    return storySynopsis;
  }

  if (issue.notes.trim().length > 0) {
    return issue.notes.trim();
  }

  return "";
}

export function extractReleaseYear(issue: GcdIssue): number | undefined {
  const fromKeyDate = Number.parseInt(issue.keyDate.slice(0, 4), 10);

  if (Number.isFinite(fromKeyDate)) {
    return fromKeyDate;
  }

  const fromPublication = Number.parseInt(
    issue.publicationDate.replace(/\D/g, "").slice(-4),
    10,
  );

  return Number.isFinite(fromPublication) ? fromPublication : undefined;
}
