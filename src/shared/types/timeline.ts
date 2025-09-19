export type TimelineEntryType = 'prompt' | 'drawing';

export interface TimelineEntry {
  id: string;
  type: TimelineEntryType;
  author: string;
  text?: string;
  image?: string;
  promptId?: string | null;
  createdAtISO: string;
  timestampLabel: string;
}
