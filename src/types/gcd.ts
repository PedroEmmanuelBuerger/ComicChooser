export interface GcdPaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface GcdPublisher {
  id: number;
  name: string;
  country: string;
  yearBegan: number | null;
  yearEnded: number | null;
  notes: string;
  apiUrl: string;
}

export interface GcdSeries {
  id: number;
  name: string;
  country: string;
  language: string;
  yearBegan: number | null;
  yearEnded: number | null;
  publisherId: number | null;
  publisherApiUrl: string;
  activeIssueUrls: string[];
  issueDescriptors: string[];
  publishingFormat: string;
  notes: string;
  apiUrl: string;
}

export interface GcdStory {
  type: string;
  title: string;
  feature: string;
  sequenceNumber: number;
  pageCount: number | null;
  genre: string;
  synopsis: string;
  characters: string;
  script: string;
  pencils: string;
  inks: string;
  colors: string;
  letters: string;
  editing: string;
}

export interface GcdSeriesOverviewItem {
  issueId: number;
  descriptor: string;
  number: string;
  publicationDate: string;
  keyDate: string;
  coverUrl: string;
  longestStory: GcdStory | null;
}

export interface GcdIssue {
  id: number;
  seriesName: string;
  number: string;
  descriptor: string;
  title: string;
  publicationDate: string;
  keyDate: string;
  pageCount: number | null;
  editing: string;
  indiciaPublisher: string;
  notes: string;
  ageRating: string;
  coverUrl: string | null;
  seriesId: number | null;
  seriesApiUrl: string;
  storySet: GcdStory[];
  apiUrl: string;
}
