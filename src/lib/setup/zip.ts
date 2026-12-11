import JSZip from "jszip"; // npm i jszip (skip if already installed)

export const SAMPLE_ZIP_NAME = "optixon-people-sample.zip";

function placeholderJpeg(): Promise<Blob> {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  if (g) {
    g.fillStyle = "#cbd5e1";
    g.fillRect(0, 0, 64, 64);
  }
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Could not build sample image."))), "image/jpeg", 0.8));
}

/**
 * Sample ZIP layout: <EmployeeId>_<Full Name>/photo1.jpg ...
 * The images are placeholders. Replace them with real face photos before uploading.
 */
export async function buildSampleZip(): Promise<Blob> {
  const zip = new JSZip();
  const jpg = await placeholderJpeg();
  const people: [string, string][] = [["EMP001", "Aarav Sharma"], ["EMP002", "Diya Patel"]];
  for (const [id, name] of people) {
    for (let i = 1; i <= 3; i++) zip.file(`${id}_${name}/photo${i}.jpg`, jpg);
  }
  zip.file(
    "README.txt",
    "One folder per person, named <EmployeeId>_<Full Name>, for example EMP001_Aarav Sharma.\n" +
      "Put up to 5 clear photos in each folder (photo1.jpg, photo2.jpg, ...), one face per photo.\n" +
      "The photos in this sample are placeholders: replace them with real photos before uploading.\n"
  );
  return zip.generateAsync({ type: "blob" });
}