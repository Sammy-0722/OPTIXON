
export default function RecognizeFacePage() {
  return (
    <div className="min-h-screen bg-[#0b1425] p-6 lg:p-6">

      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white">
          Recognize Face
        </h1>

        <p className="mt-2 text-sm text-slate-400">
          Upload an image to identify a registered person.
        </p>
      </div>

      <div className="max-w-3xl rounded-xl border border-slate-800 bg-[#111c30] p-6">

        <h2 className="font-semibold text-white">
          Image Recognition
        </h2>

        <p className="mt-2 text-xs text-slate-500">
          Select an image containing one or more faces.
        </p>

        <div className="mt-6 rounded-xl border-2 border-dashed border-slate-700 p-12 text-center">

          <div className="text-2xl text-blue-400">◎</div>

          <p className="mt-4 text-sm text-white">
            Upload an image for recognition
          </p>

          <input
            type="file"
            accept="image/*"
            className="mt-5 block w-full text-sm text-slate-400 file:mr-4 file:rounded-lg file:border-0 file:bg-blue-600 file:px-4 file:py-2 file:text-white"
          />

        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            className="rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-500"
          >
            Recognize Face
          </button>
        </div>

      </div>
    </div>
  );
}
