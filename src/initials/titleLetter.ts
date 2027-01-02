const NOTE_TYPES = [
  "article", "blog", "book", "briefing", "deck", "draft", "essay", "guide", "idea", "interview", "meeting", "memo", "note", "notes", "outline",
  "paper", "podcast", "post", "presentation", "project", "report", "research", "review", "summary", "talk", "template", "transcript", "video", "webinar",
];
const TYPE_PREFIX = new RegExp(`^\\s*[([](?:${NOTE_TYPES.join("|")})[)\\]]\\s*(?=\\S)`, "iu");

export function titleLetter(title: string, draws: (letter: string) => boolean): string | null {
  const first = /\p{L}/u.exec(title.normalize("NFC").replace(TYPE_PREFIX, ""))?.[0];
  const letter = first?.toUpperCase();
  return letter !== undefined && draws(letter) ? letter : null;
}
