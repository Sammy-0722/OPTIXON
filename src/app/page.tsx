
import Link from "next/link";

export default function Home() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0b1425]">
      <div className="text-center">
        <h1 className="text-3xl font-bold text-white">
          OPTIXON FACE
        </h1>

        <p className="mt-2 text-slate-400">
          Face Recognition Management System
        </p>

        <Link
          href="/dashboard"
          className="mt-6 inline-block rounded-lg bg-blue-600 px-6 py-3 text-white hover:bg-blue-700"
        >
          Open Dashboard
        </Link>
      </div>
    </div>
  );
}
