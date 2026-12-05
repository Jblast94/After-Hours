export interface CharacterCard {
  id: string;
  name: string;
  tagline: string;
  description: string;
  personality: string;
  firstMessage: string;
  scenario: string;
  avatarUrl: string;
  voiceName: string; // e.g. 'Aoede', 'Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'
  relationship: number; // 0 to 100
  tags: string[];
  systemPrompt?: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: number;
  type: 'dialogue' | 'action' | 'system' | 'thought';
}

export interface GameScene {
  id: string;
  title: string;
  location: string;
  timeOfDay: 'Morning' | 'Afternoon' | 'Evening' | 'Midnight';
  mood: string;
  backgroundUrl: string;
  activeCharacterId: string;
}

export interface JournalEntry {
  id: string;
  timestamp: number;
  title: string;
  summary: string;
  characterId: string;
  sceneTitle: string;
}

export interface GameSession {
  id: string;
  userId: string;
  createdAt: number;
  updatedAt: number;
  currentScene: GameScene;
  activeCharacter: CharacterCard;
  relationshipGauges: Record<string, number>;
  journal: JournalEntry[];
  transcript: ChatMessage[];
}
