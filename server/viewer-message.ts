export interface ViewerMessage {
  platform: "twitch";
  id: string;
  username: string;
  displayName: string;
  text: string;
  color: string | null;
  timestamp: number;
}
