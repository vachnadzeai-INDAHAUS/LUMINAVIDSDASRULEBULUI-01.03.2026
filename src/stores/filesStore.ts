import { create } from 'zustand';

export interface FileItem {
  id: string;
  file: File;
  preview: string;
}

interface FilesState {
  files: FileItem[];
  enabledPlatforms: Record<string, boolean>;
  addFiles: (files: FileItem[]) => void;
  removeFile: (index: number) => void;
  reorderFiles: (newFiles: FileItem[]) => void;
  clearFiles: () => void;
  togglePlatform: (id: string) => void;
  setPlatform: (id: string, enabled: boolean) => void;
  clearPlatforms: () => void;
}

export const useFilesStore = create<FilesState>((set) => ({
  files: [],
  enabledPlatforms: {
    tiktok: false,
    instagram: false,
    facebook: false,
    youtube: false
  },
  addFiles: (newFiles) => set((state) => ({ 
    files: [...state.files, ...newFiles].slice(0, 100) 
  })),
  removeFile: (index) => set((state) => {
    const newFiles = [...state.files];
    URL.revokeObjectURL(newFiles[index].preview);
    newFiles.splice(index, 1);
    return { files: newFiles };
  }),
  reorderFiles: (newFiles) => set({ files: newFiles }),
  clearFiles: () => set((state) => {
    state.files.forEach(f => URL.revokeObjectURL(f.preview));
    return { files: [] };
  }),
  togglePlatform: (id) => set((state) => ({
    enabledPlatforms: {
      ...state.enabledPlatforms,
      [id]: !state.enabledPlatforms[id]
    }
  })),
  setPlatform: (id, enabled) => set((state) => ({
    enabledPlatforms: {
      ...state.enabledPlatforms,
      [id]: enabled
    }
  })),
  clearPlatforms: () => set({
    enabledPlatforms: {
      tiktok: false,
      instagram: false,
      facebook: false,
      youtube: false
    }
  }),
}));
