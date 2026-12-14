
export default function RegisterPersonPage() {
  return (
    <div className="min-h-screen bg-[#0b1425] p-6 lg:p-6">

      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white">
          Register Person
        </h1>

        <p className="mt-2 text-sm text-slate-400">
          Add a new identity to the face recognition database.
        </p>
      </div>

      <div className="max-w-3xl rounded-xl border border-slate-800 bg-[#111c30] p-6">

        <h2 className="mb-6 font-semibold text-white">
          Personal Information
        </h2>

        <div className="grid gap-5 sm:grid-cols-2">

          <div>
            <label className="mb-2 block text-sm text-slate-300">
              Full Name
            </label>

            <input
              type="text"
              placeholder="Enter full name"
              className="w-full rounded-lg border border-slate-700 bg-[#0b1425] px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm text-slate-300">
              Email Address
            </label>

            <input
              type="email"
              placeholder="Enter email"
              className="w-full rounded-lg border border-slate-700 bg-[#0b1425] px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
            />
          </div>

        </div>

        <div className="mt-6">
          <label className="mb-3 block text-sm text-slate-300">
            Face Image
          </label>

          <div className="rounded-xl border-2 border-dashed border-slate-700 p-10 text-center">
            <div className="text-2xl text-blue-400">↑</div>

            <p className="mt-3 text-sm text-white">
              Upload a face image
            </p>

            <p className="mt-2 text-xs text-slate-500">
              PNG, JPG or JPEG
            </p>

            <input
              type="file"
              accept="image/png,image/jpeg"
              className="mt-5 block w-full text-sm text-slate-400 file:mr-4 file:rounded-lg file:border-0 file:bg-blue-600 file:px-4 file:py-2 file:text-white"
            />
          </div>
        </div>

        <div className="mt-8 flex justify-end">
          <button
            type="button"
            className="rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-500"
          >
            Register Person
          </button>
        </div>

      </div>
    </div>
  );
}
