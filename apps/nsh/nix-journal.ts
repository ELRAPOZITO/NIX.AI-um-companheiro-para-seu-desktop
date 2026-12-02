import { signal, Storage } from "nsh";

const ALBUM_KEY = "nix-photo-album";
const LEGACY_PHOTO_KEY = "nix-last-photo";
const MEMORY_KEY = "nix-memory";
const CLOCK_KEY = "nix-standby-clock";

export const nixAlbumLimit = 6;
export const nixMemoryLimit = 500;
const albumCharacterBudget = 1_500_000;

type Photo = { id: string; image: string; takenAt: number | null };
type Memory = { note: string; useInGemini: boolean };

export function createNixJournal() {
  const photos = signal<readonly Photo[]>([]);
  const memory = signal<Memory>({ note: "", useInGemini: false });
  const clockEnabled = signal(true);
  const albumLoaded = Promise.all([
    Storage.getItem(ALBUM_KEY),
    Storage.getItem(LEGACY_PHOTO_KEY),
  ]).then(async ([album, previousPhoto]) => {
    if (album) photos.set(JSON.parse(album) as Photo[]);
    else if (previousPhoto) {
      const migrated = [{ id: "previous", image: previousPhoto, takenAt: null }];
      await Storage.setItem(ALBUM_KEY, JSON.stringify(migrated));
      photos.set(migrated);
    }
    if (previousPhoto) await Storage.removeItem(LEGACY_PHOTO_KEY);
  });
  const memoryLoaded = Storage.getItem(MEMORY_KEY).then((savedMemory) => {
    if (savedMemory) memory.set(JSON.parse(savedMemory) as Memory);
  });
  const clockLoaded = Storage.getItem(CLOCK_KEY).then((clock) => {
    clockEnabled.set(clock !== "false");
  });

  const loaded = Promise.all([albumLoaded, memoryLoaded, clockLoaded]);
  let photoWrites = Promise.resolve();
  async function updateAlbum(update: (current: readonly Photo[]) => readonly Photo[]) {
    const write = photoWrites.then(async () => {
      await albumLoaded;
      const next = update(photos());
      await Storage.setItem(ALBUM_KEY, JSON.stringify(next));
      photos.set(next);
    });
    photoWrites = write.catch(() => {});
    return write;
  }

  return {
    loaded,
    photos: () => photos(),
    memory: () => memory(),
    clockEnabled: () => clockEnabled(),
    async savePhoto(image: string) {
      const takenAt = Date.now();
      await updateAlbum((current) => {
        const previousId = Number(current[0]?.id) || 0;
        const id = String(Math.max(takenAt, previousId + 1));
        const recent: Photo[] = [{ id, image, takenAt }];
        let characters = image.length;
        for (const item of current.slice(0, nixAlbumLimit - 1)) {
          characters += item.image.length;
          if (characters > albumCharacterBudget) break;
          recent.push(item);
        }
        return recent;
      });
    },
    deletePhoto(id: string) {
      return updateAlbum((current) => current.filter((photo) => photo.id !== id));
    },
    async saveMemory(note: string, useInGemini: boolean) {
      await memoryLoaded;
      const next = { note: note.trim().slice(0, nixMemoryLimit), useInGemini };
      await Storage.setItem(MEMORY_KEY, JSON.stringify(next));
      memory.set(next);
    },
    async setClockEnabled(enabled: boolean) {
      await clockLoaded;
      await Storage.setItem(CLOCK_KEY, String(enabled));
      clockEnabled.set(enabled);
    },
  };
}
