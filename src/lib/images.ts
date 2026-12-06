export function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("Velg et bilde."));
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxEdge = 1600;
      const scale = Math.min(1, maxEdge / Math.max(img.width, img.height, 1));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Kunne ikke behandle bildet."));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      let data = canvas.toDataURL("image/jpeg", 0.72);
      if (data.length > 900_000) data = canvas.toDataURL("image/jpeg", 0.5);
      if (data.length > 900_000) {
        reject(new Error("Bildet er for stort. Prøv et mindre bilde."));
        return;
      }
      resolve(data);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Kunne ikke lese bildet. Bruk JPG eller PNG."));
    };
    img.src = url;
  });
}

const FILE_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp", "text/plain"];

export function readResourceFile(file: File): Promise<{ name: string; mime: string; data: string }> {
  if (!FILE_TYPES.includes(file.type)) {
    return Promise.reject(new Error("Bruk PDF, bilde eller en vanlig tekstfil."));
  }
  if (file.size > 700_000) {
    return Promise.reject(new Error("Filen er for stor (maks ca. 700 kB)."));
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const data = String(reader.result ?? "");
      if (data.length > 1_200_000) {
        reject(new Error("Filen er for stor."));
        return;
      }
      resolve({ name: file.name.slice(0, 180), mime: file.type, data });
    };
    reader.onerror = () => reject(new Error("Kunne ikke lese filen."));
    reader.readAsDataURL(file);
  });
}
