export interface PanelScript {
  panel: number;
  character: string;
  description: string;
  dialogue: string;
}

export interface Character {
  name: string;
  description: string;
  sheetImage?: string | null;
}

export interface FullScript {
  characters: Character[];
  panels: PanelScript[];
}

export interface Plot {
  title: string;
  synopsis: string;
}

export interface SavedComic {
  id: string;
  createdAt: string;
  topic: string;
  artStyle: string;
  category: string;
  panelCount: number;
  plot: Plot;
  script: FullScript;
  images: (string | null)[];
}
