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
  songLink: string;
}

export interface GroupedSong {
  songName: string;
  artist: string;
  versions: SongVersion[];
}
