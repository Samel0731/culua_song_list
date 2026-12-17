export interface SongVersion {
  artist?: string;
  /** Talent who sang this version; older data without it is CULUA. */
  talent?: string;
  streamIncomplete?: boolean;
  date: string;
  streamUrl: string;
  streamTitle: string;
  timestamp: string;
  timestampSeconds: number;
  /** Place in the setlist, only when another song of the stream has the same start time. */
  position?: number;
  songLink: string;
}

export interface GroupedSong {
  songName: string;
  artist: string;
  versions: SongVersion[];
}
