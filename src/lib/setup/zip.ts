import JSZip from "jszip"; // npm i jszip (skip if already installed)

export const SAMPLE_ZIP_NAME = "optixon-people-sample.zip";
export const SAMPLE_FOLDER_ZIP_NAME = "optixon-people-folders-sample.zip";

export type SampleKind = "sheet" | "folders";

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

const PLACEHOLDER_NOTE = "The photos in this sample are placeholders: replace them with real photos before uploading.\n";

/**
 * "sheet" (default): people.csv + photos. The photos column lists files, paths or a folder;
 *   leave it empty and photos named after the employee ID (EMP003_1.jpg) are found automatically.
 * "folders": <EmployeeId>_<Full Name>/photo1.jpg ...
 * The images are placeholders. Replace them with real face photos before uploading.
 */
export async function buildSampleZip(kind: SampleKind = "sheet"): Promise<Blob> {
  const zip = new JSZip();
  const jpg = await placeholderJpeg();

  if (kind === "folders") {
    const people: [string, string][] = [["EMP001", "Aarav Sharma"], ["EMP002", "Diya Patel"]];
    for (const [id, name] of people) {
      for (let i = 1; i <= 3; i++) zip.file(`${id}_${name}/photo${i}.jpg`, jpg);
    }
    zip.file(
      "README.txt",
      "One folder per person, named <EmployeeId>_<Full Name>, for example EMP001_Aarav Sharma.\n" +
        "Put up to 5 clear photos in each folder (photo1.jpg, photo2.jpg, ...), one face per photo.\n" +
        PLACEHOLDER_NOTE
    );
    return zip.generateAsync({ type: "blob" });
  }

  zip.file(
    "people.csv",
    [
      "employeeId,name,photos",
      "EMP001,Aarav Sharma,photos/aarav_1.jpg;photos/aarav_2.jpg",
      "EMP002,Diya Patel,diya_front.jpg;diya_side.jpg",
      "EMP003,Kabir Singh,",
    ].join("\n") + "\n"
  );
  for (const f of ["aarav_1", "aarav_2", "diya_front", "diya_side", "EMP003_1", "EMP003_2"]) {
    zip.file(`photos/${f}.jpg`, jpg);
  }
  zip.file(
    "README.txt",
    "people.csv (or people.xlsx) has one row per person with the columns: employeeId, name, photos.\n" +
      "photos lists file names or paths separated by ; (for example photos/a.jpg;photos/b.jpg), or a folder name.\n" +
      "Leave photos empty to use every photo whose name starts with the employee ID (EMP003_1.jpg, EMP003_2.jpg).\n" +
      "Photos can have any name and sit anywhere in the ZIP. Up to 5 per person, one face per photo.\n" +
      "Prefer folders? Use <EmployeeId>_<Full Name>/ folders instead and leave out the spreadsheet.\n" +
      PLACEHOLDER_NOTE
  );
  return zip.generateAsync({ type: "blob" });
}