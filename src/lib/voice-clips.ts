// Opt-in device storage. No audio is sent to the account history.
export function voiceClip(owner: string, id: string, write?: Blob | null) {
  return new Promise<Blob | undefined>((resolve, reject) => {
    const db = indexedDB.open("frogo-clips:" + owner, 1);
    db.onerror = () => reject(db.error);
    db.onupgradeneeded = () => db.result.createObjectStore("clips");
    db.onsuccess = () => {
      const tx = db.result.transaction(
        "clips",
        write === undefined ? "readonly" : "readwrite",
      );
      const table = tx.objectStore("clips");
      const req =
        write === undefined
          ? table.get(id)
          : write
            ? table.put(write, id)
            : table.delete(id);
      tx.oncomplete = () => {
        db.result.close();
        resolve(req.result instanceof Blob ? req.result : undefined);
      };
      tx.onabort = () => {
        db.result.close();
        reject(tx.error);
      };
    };
  });
}
